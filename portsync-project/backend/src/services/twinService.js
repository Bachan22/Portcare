import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { settingsRepository } from '../repositories/settingsRepository.js';
import { allocationRepository } from '../repositories/allocationRepository.js';
import { kpiService } from './kpiService.js';
import { simulationService } from './simulation.js';

export const twinService = {
  getTwinSnapshot() {
    const berths = berthRepository.findAll();
    const cranes = craneRepository.findAll();
    const vehicles = vehicleRepository.findAll();
    const drivers = driverRepository.findAll();
    const ships = shipRepository.findAll();
    const warehouses = warehouseRepository.findAll();
    const containers = containerRepository.findAll();
    const dispatches = dispatchRepository.findAll();
    const settings = settingsRepository.getAll();

    // Dwell windows from shared kpiService function
    const { windows } = kpiService.computeBerthWindows(berths, ships, settings);

    // Map drivers to vehicles
    const driverMap = new Map(drivers.map(d => [d.id, d.name]));

    // Map container counts to ships (import + onboard export counts)
    const shipContainers = {};
    const shipExportContainers = {};
    for (const c of containers) {
      if (c.direction === 'export') {
        if (c.booked_vessel_id && c.export_stage === 'export_on_vessel') {
          shipExportContainers[c.booked_vessel_id] = (shipExportContainers[c.booked_vessel_id] || 0) + 1;
        }
        continue;
      }
      if (c.ship_id) {
        shipContainers[c.ship_id] = (shipContainers[c.ship_id] || 0) + 1;
      }
    }

    // Map container counts to warehouses (exclude export_on_vessel & exported)
    const warehouseContainers = {};
    for (const c of containers) {
      if (c.warehouse_id && (c.direction !== 'export' || (c.export_stage !== 'export_on_vessel' && c.export_stage !== 'exported'))) {
        if (!warehouseContainers[c.warehouse_id]) warehouseContainers[c.warehouse_id] = [];
        warehouseContainers[c.warehouse_id].push({
          id: c.id,
          stage: c.stage,
          ship_id: c.ship_id,
          priority: c.priority,
          cargo_type: c.cargo_type,
          direction: c.direction || 'import',
          export_stage: c.export_stage || null
        });
      }
    }

    // Map containers to dispatches
    const dispatchContainers = {};
    for (const c of containers) {
      if (c.dispatch_id) {
        if (!dispatchContainers[c.dispatch_id]) dispatchContainers[c.dispatch_id] = [];
        dispatchContainers[c.dispatch_id].push(c.id);
      }
    }

    // Enriched ships
    const allShips = ships.map(s => ({
      id: s.id,
      name: s.name,
      status: s.status,
      priority: s.priority,
      cargo: s.cargo_type,
      cargo_type: s.cargo_type,
      berth: s.berth_id,
      berth_id: s.berth_id,
      eta: s.eta_min,
      eta_min: s.eta_min,
      container_count: shipContainers[s.name] || 0,
      onboard_export_count: shipExportContainers[s.name] || 0,
      export_phase: s.export_phase || 'none',
      docked_at: s.docked_at
    }));

    const dockedShips = allShips.filter(s => s.status === 'Docked');
    const queuedShips = allShips.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval');

    // Enriched berths with window state and dwell time
    const enrichedBerths = berths.map(b => {
      const win = windows[b.id] || {};
      return {
        id: b.id,
        status: b.status,
        ship: b.ship_id || '-',
        ship_id: b.ship_id || null,
        dwell_seconds: win.dwell_seconds || 0,
        window_state: win.window_state || null,
        docked_at: win.docked_at || null
      };
    });

    // Enriched cranes
    const enrichedCranes = cranes.map(c => {
      let currentTask = 'Idle';
      if (c.status === 'Active') {
        currentTask = 'Discharging vessel';
      } else if (c.status === 'Maintenance') {
        currentTask = 'Scheduled maintenance';
      }
      return {
        id: c.id,
        status: c.status,
        health: c.health,
        distance_m: c.distance_m,
        utilization: c.utilization,
        current_task: currentTask
      };
    });

    // Active allocations
    const activeAllocations = allocationRepository.findAll().filter(a => !a.released_at);
    const vehicleAllocMap = new Map();
    for (const a of activeAllocations) {
      if (a.vehicle_id) {
        vehicleAllocMap.set(a.vehicle_id, a);
      }
    }

    // Enriched vehicles (trucks): real 1:1 records matching Equipment & Allocation tabs
    const enrichedVehicles = vehicles.map(v => {
      const alloc = vehicleAllocMap.get(v.id);
      const assignedShip = alloc ? alloc.ship_id : null;
      const assignedBerth = alloc ? alloc.berth_id : null;
      const assignedCrane = alloc ? alloc.crane_id : null;
      const assignedWarehouse = alloc ? (typeof alloc.warehouse_id === 'number' ? `WH-${alloc.warehouse_id - 130}` : alloc.warehouse_id) : null;
      const assignedDispatch = alloc ? alloc.dispatch_id : null;

      // Find active container for this allocation mission
      let assignedContainer = null;
      if (assignedShip) {
        const candidate = containers.find(c => c.ship_id === assignedShip && (c.stage === 1 || c.stage === 2 || c.stage === 3));
        if (candidate) assignedContainer = candidate.id;
      }

      // Determine human-readable destination
      let destination = 'Parking Bay 1';
      if (v.status === 'Loading') {
        destination = assignedBerth ? `Berth ${assignedBerth} (${assignedCrane || 'Crane'})` : 'Quay Apron';
      } else if (v.status === 'Moving') {
        if (assignedWarehouse) destination = `Warehouse ${assignedWarehouse}`;
        else if (assignedDispatch) destination = `Gate / ${assignedDispatch}`;
        else destination = 'Yard Distribution Lane';
      } else if (v.status === 'Maintenance') {
        destination = 'Workshop Service Bay';
      } else if (v.status === 'Idle' || v.status === 'Available') {
        destination = 'Depot Staging Area';
      }

      return {
        id: v.id,
        status: v.status,
        fuel: v.fuel_pct,
        fuel_pct: v.fuel_pct,
        health: v.health_pct,
        health_pct: v.health_pct,
        distance: v.distance_km,
        distance_km: v.distance_km,
        driver_id: (alloc && alloc.driver_id) || v.driver_id,
        driver: driverMap.get((alloc && alloc.driver_id) || v.driver_id) || 'Unassigned',
        assigned_ship: assignedShip,
        assigned_berth: assignedBerth,
        assigned_crane: assignedCrane,
        assigned_warehouse: assignedWarehouse,
        assigned_dispatch: assignedDispatch,
        assigned_container: assignedContainer,
        destination: destination
      };
    });

    // Enriched warehouses
    const enrichedWarehouses = warehouses.map(w => {
      const items = warehouseContainers[w.id] || warehouseContainers[w.name] || [];
      return {
        id: w.id,
        name: w.name,
        capacity: w.capacity_units || 50,
        fill_pct: w.utilization_pct || 0,
        utilization_pct: w.utilization_pct || 0,
        container_count: items.length,
        containers: items
      };
    });

    // Enriched dispatches
    const enrichedDispatches = dispatches.map(d => ({
      id: d.id,
      mode: d.mode,
      destination: d.destination,
      departs_at: d.departs_at,
      status: d.status,
      container_count: d.container_count,
      containers: dispatchContainers[d.id] || []
    }));

    // Tracked containers (compact representation for 3D digital twin)
    const trackedContainers = containers.map(c => ({
      id: c.id,
      bill_of_lading: c.bill_of_lading,
      booking_no: c.booking_no,
      ship_id: c.ship_id,
      stage: c.stage,
      priority: c.priority,
      cargo_type: c.cargo_type,
      location: c.location,
      warehouse_id: c.warehouse_id,
      dispatch_id: c.dispatch_id,
      direction: c.direction || 'import',
      export_stage: c.export_stage || null,
      booked_vessel_id: c.booked_vessel_id || null,
      destination_port: c.destination_port || null
    }));

    return {
      berths: enrichedBerths,
      ships: allShips,
      dockedShips,
      queuedShips,
      cranes: enrichedCranes,
      trucks: enrichedVehicles,
      vehicles: enrichedVehicles,
      warehouses: enrichedWarehouses,
      dispatches: enrichedDispatches,
      allocations: activeAllocations,
      trackedContainers,
      kpis: kpiService.computeKpis()
    };
  },

  calculateScenario({ cranesDown = 0, extraShips = 0 }) {
    const cd = Math.max(0, parseInt(cranesDown, 10) || 0);
    const xs = Math.max(0, parseInt(extraShips, 10) || 0);
    const kpis = kpiService.computeKpis();
    const baseTurnaround = kpis.avgTurnaround || 6.2;

    const turnaroundWithoutPortSync = Number((baseTurnaround + 0.85 * cd + 0.55 * xs + 0.2 * cd * xs).toFixed(1));
    const turnaroundWithPortSync = Number((baseTurnaround + 0.3 * cd + 0.2 * xs).toFixed(1));

    let advice = 'Normal operations. No action needed.';
    if (cd + xs > 0) {
      if (cd >= 3) {
        advice = 'Move idle cranes to the busiest berth and hold low-priority ships at anchorage.';
      } else if (xs >= 3) {
        advice = 'Open a free berth early and allocate high-priority ships first.';
      } else {
        advice = 'Reassign idle cranes to cover the gap.';
      }
    }

    return {
      cranesDown: cd,
      extraShips: xs,
      baseTurnaround,
      turnaroundWithoutPortSync,
      turnaroundWithPortSync,
      advice
    };
  },

  runSimulation(params) {
    const snapshot = this.getTwinSnapshot();
    return simulationService.simulate(params, snapshot);
  }
};
