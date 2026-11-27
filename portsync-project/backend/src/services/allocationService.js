import { getDatabase } from '../db/database.js';
import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { alertRepository } from '../repositories/alertRepository.js';
import { allocationRepository } from '../repositories/allocationRepository.js';
import { publish } from '../events.js';

export const allocationService = {
  scoreCrane(crane) {
    // 0.35 * (Idle ? 1 : 0.25) + 0.35 * health/100 + 0.30 * (1 - distance_m/40)
    const idleWeight = crane.status === 'Idle' ? 1.0 : 0.25;
    const healthWeight = crane.health / 100;
    const distanceWeight = 1 - (crane.distance_m / 40);
    const r = 0.35 * idleWeight + 0.35 * healthWeight + 0.30 * distanceWeight;
    return Math.max(0, Math.round(r * 100));
  },

  scoreVehicle(vehicle) {
    // 0.30 * (Idle ? 1 : 0.2) + 0.25 * fuel/100 + 0.25 * health/100 + 0.20 * (1 - distance_km/6)
    const idleWeight = vehicle.status === 'Idle' ? 1.0 : 0.2;
    const fuelWeight = vehicle.fuel_pct / 100;
    const healthWeight = vehicle.health_pct / 100;
    const distanceWeight = 1 - (vehicle.distance_km / 6);
    const r = 0.30 * idleWeight + 0.25 * fuelWeight + 0.25 * healthWeight + 0.20 * distanceWeight;
    return Math.max(0, Math.round(r * 100));
  },

  scoreDriver(driver) {
    // 0.50 * (Available ? 1 : 0) + 0.30 * (1 - hours/10) + 0.20 * skill
    const availWeight = driver.duty === 'Available' ? 1.0 : 0;
    const hoursWeight = 1 - (driver.hours_today / 10);
    const skillWeight = driver.skill;
    const r = 0.50 * availWeight + 0.30 * hoursWeight + 0.20 * skillWeight;
    return Math.max(0, Math.round(r * 100));
  },

  getRecommendations(shipId) {
    const ship = shipRepository.findById(shipId);
    if (!ship) {
      const err = new Error(`Ship not found: ${shipId}`);
      err.status = 404;
      throw err;
    }

    const containers = containerRepository.findByShip(ship.name);
    const berths = berthRepository.findAll().filter(b => b.status === 'Vacant');
    
    // Cranes excluding Maintenance
    const cranes = craneRepository.findAll()
      .filter(c => c.status !== 'Maintenance')
      .map(c => ({ id: c.id, score: this.scoreCrane(c), status: c.status, health: c.health }))
      .sort((a, b) => b.score - a.score);

    // Vehicles excluding Maintenance
    const vehicles = vehicleRepository.findAll()
      .filter(v => v.status !== 'Maintenance')
      .map(v => ({ id: v.id, score: this.scoreVehicle(v), status: v.status, fuel: v.fuel_pct, health: v.health_pct }))
      .sort((a, b) => b.score - a.score);

    // Drivers: duty must be Available
    const drivers = driverRepository.findAll()
      .filter(d => d.duty === 'Available')
      .map(d => ({ id: d.id, name: d.name, score: this.scoreDriver(d), duty: d.duty, hours: d.hours_today, trips: d.trips }))
      .sort((a, b) => b.score - a.score);

    // Warehouses (non-rail, sorted by lowest utilization)
    const warehouses = warehouseRepository.findAll()
      .filter(w => w.type !== 'Rail load')
      .sort((a, b) => a.utilization_pct - b.utilization_pct);

    // Default dispatch route: Rail to Delhi ICD if containers >= 6 else Road to Pune
    const defaultDispatch = containers.length >= 6 ? 'Rail to Delhi ICD' : 'Road to Pune';
    const dispatchOptions = [
      'Rail to Delhi ICD',
      'Rail to Ahmedabad',
      'Road to Pune',
      'Road to Nashik'
    ];

    // Estimated dispatch time: now + 28 minutes
    const now = new Date();
    const estTime = new Date(now.getTime() + 28 * 60000).toTimeString().slice(0, 5);

    const warnings = [];
    if (!berths.length) warnings.push('No berth is free. Reopen a berth or depart a docked ship first.');
    if (!cranes.length) warnings.push('No crane is available.');
    if (!vehicles.length) warnings.push('No vehicle is available.');
    if (!drivers.length) warnings.push('No driver is available. Set a driver to Available on Fleet.');

    return {
      ship: {
        id: ship.id,
        name: ship.name,
        priority: ship.priority,
        cargo_type: ship.cargo_type,
        status: ship.status,
        container_count: containers.length
      },
      berths: berths.map(b => ({ id: b.id, label: `Berth ${b.id}` })),
      cranes,
      vehicles,
      drivers,
      warehouses: warehouses.map(w => ({ id: w.id, name: w.name, free_pct: Math.round(100 - w.utilization_pct) })),
      dispatches: dispatchOptions,
      defaults: {
        berth_id: berths[0]?.id || null,
        crane_id: cranes[0]?.id || null,
        vehicle_id: vehicles[0]?.id || null,
        driver_name: drivers[0]?.name || null,
        warehouse_name: warehouses[0]?.name || null,
        dispatch_route: defaultDispatch,
        estimated_time: estTime
      },
      containers,
      warnings
    };
  },

  approveAllocation({ shipId, berthId, craneId, vehicleId, driverName, warehouseName, dispatchRoute }) {
    const db = getDatabase();

    // Must run as a single atomic transaction
    const execute = db.transaction(() => {
      // 1. Validation inside transaction
      const ship = shipRepository.findById(shipId, db);
      if (!ship) {
        const err = new Error(`Ship not found: ${shipId}`);
        err.status = 404;
        throw err;
      }

      if (ship.status === 'Docked') {
        const err = new Error(`Ship ${ship.name} is already docked.`);
        err.status = 409;
        throw err;
      }

      const berth = berthRepository.findById(berthId, db);
      if (!berth) {
        const err = new Error(`Berth not found: ${berthId}`);
        err.status = 404;
        throw err;
      }
      if (berth.status !== 'Vacant') {
        const err = new Error(`Berth ${berthId} is not vacant (status: ${berth.status}).`);
        err.status = 409;
        throw err;
      }

      const crane = craneRepository.findById(craneId, db);
      if (!crane) {
        const err = new Error(`Crane not found: ${craneId}`);
        err.status = 404;
        throw err;
      }
      if (crane.status === 'Maintenance') {
        const err = new Error(`Crane ${craneId} is under maintenance.`);
        err.status = 409;
        throw err;
      }

      const vehicle = vehicleRepository.findById(vehicleId, db);
      if (!vehicle) {
        const err = new Error(`Vehicle not found: ${vehicleId}`);
        err.status = 404;
        throw err;
      }
      if (vehicle.status === 'Maintenance') {
        const err = new Error(`Vehicle ${vehicleId} is under maintenance.`);
        err.status = 409;
        throw err;
      }

      const driver = driverRepository.findByName(driverName, db);
      if (!driver) {
        const err = new Error(`Driver not found: ${driverName}`);
        err.status = 404;
        throw err;
      }
      if (driver.duty !== 'Available') {
        const err = new Error(`Driver ${driverName} is not available (duty: ${driver.duty}).`);
        err.status = 409;
        throw err;
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const shipContainers = containerRepository.findByShip(ship.name, db);

      // 2. Berth becomes Occupied, stores ship name. Ship becomes Docked with docked_at.
      berthRepository.update(berthId, { status: 'Occupied', ship_id: ship.name }, db);
      shipRepository.update(ship.name, {
        status: 'Docked',
        berth_id: berthId,
        docked_at: nowIso,
        eta_min: 0
      }, db);

      // 3. Crane becomes Active. Vehicle becomes Loading. Driver becomes On trip and trips += 1.
      craneRepository.update(craneId, { status: 'Active' }, db);
      vehicleRepository.update(vehicleId, { status: 'Loading' }, db);
      driverRepository.update(driver.name, {
        duty: 'On trip',
        trips: driver.trips + 1
      }, db);

      // 4. Resolve warehouse & dispatch first so containers can be traced to both
      let targetWarehouse = null;
      if (warehouseName) {
        targetWarehouse = warehouseRepository.findByName(warehouseName, db);
      }

      const allDispatches = dispatchRepository.findAll(db);
      const nextDispId = `DSP-${301 + allDispatches.length}`;
      let mode = 'Road';
      let dest = dispatchRoute;
      const routeIdx = dispatchRoute.indexOf(' to ');
      if (routeIdx !== -1) {
        mode = dispatchRoute.slice(0, routeIdx);
        dest = dispatchRoute.slice(routeIdx + 4);
      }
      const etaTime = new Date(now.getTime() + 28 * 60000).toTimeString().slice(0, 5);

      dispatchRepository.create({
        id: nextDispId,
        mode: mode === 'Rail' ? 'Rail' : 'Road',
        destination: dest,
        departs_at: etaTime,
        container_count: shipContainers.length,
        status: 'Scheduled'
      }, db);

      // 5. All ship's containers move to stage 1 (Allocated), location "Berth X", with warehouse_id & dispatch_id
      containerRepository.updateByShip(ship.name, {
        stage: 1,
        location: `Berth ${berthId}`,
        warehouse_id: targetWarehouse ? targetWarehouse.id : null,
        dispatch_id: nextDispId
      }, db);

      // 6. Recompute warehouse utilization by shared function
      warehouseRepository.recomputeAllUtilizations(db);

      // Create allocation record
      allocationRepository.create({
        ship_id: ship.name,
        berth_id: berthId,
        crane_id: craneId,
        vehicle_id: vehicleId,
        driver_id: driver.id,
        warehouse_id: targetWarehouse ? targetWarehouse.id : null,
        dispatch_id: nextDispId,
        created_at: nowIso,
        released_at: null
      }, db);

      // Add success alert
      alertRepository.create({
        level: 'ok',
        message: `${ship.name} allocated to Berth ${berthId} with crane ${craneId}, ${vehicleId} and driver ${driver.name}.`,
        created_at: nowIso,
        dismissed: 0
      }, db);

      return {
        ship: ship.name,
        berth: berthId,
        crane: craneId,
        vehicle: vehicleId,
        driver: driver.name,
        dispatch: nextDispId
      };
    });

    const result = execute();

    // 7. Publish SSE event
    publish({
      type: 'ALLOCATION_APPROVED',
      entity: 'ship',
      id: result.ship,
      data: result
    });

    return result;
  },

  quickAllocate({ shipId, berthId }) {
    const rec = this.getRecommendations(shipId);
    const chosenBerth = berthId || rec.defaults.berth_id;
    const chosenCrane = rec.defaults.crane_id;
    const chosenVehicle = rec.defaults.vehicle_id;
    const chosenDriver = rec.defaults.driver_name;
    const chosenWarehouse = rec.defaults.warehouse_name;
    const chosenDispatch = rec.defaults.dispatch_route;

    if (!chosenBerth) {
      const err = new Error('No vacant berth is available for quick allocation.');
      err.status = 409;
      throw err;
    }
    if (!chosenCrane) {
      const err = new Error('No operational crane is available for quick allocation.');
      err.status = 409;
      throw err;
    }
    if (!chosenVehicle) {
      const err = new Error('No operational vehicle is available for quick allocation.');
      err.status = 409;
      throw err;
    }
    if (!chosenDriver) {
      const err = new Error('No available driver is ready for quick allocation.');
      err.status = 409;
      throw err;
    }

    return this.approveAllocation({
      shipId: rec.ship.name,
      berthId: chosenBerth,
      craneId: chosenCrane,
      vehicleId: chosenVehicle,
      driverName: chosenDriver,
      warehouseName: chosenWarehouse,
      dispatchRoute: chosenDispatch
    });
  }
};
