import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { kpiRepository } from '../repositories/kpiRepository.js';
import { settingsRepository } from '../repositories/settingsRepository.js';

export const kpiService = {
  computeKpis() {
    const berths = berthRepository.findAll();
    const cranes = craneRepository.findAll();
    const vehicles = vehicleRepository.findAll();
    const drivers = driverRepository.findAll();
    const warehouses = warehouseRepository.findAll();
    const containers = containerRepository.findAll();
    const ships = shipRepository.findAll();
    const settings = settingsRepository.getAll();

    // 1. Dock occupancy
    const totalBerths = berths.length || 1;
    const occupiedBerths = berths.filter(b => b.status === 'Occupied').length;
    const dockOccupancyPct = Math.round((occupiedBerths / totalBerths) * 100);

    // 2. Fleet availability
    const totalVehicles = vehicles.length || 1;
    const availableVehicles = vehicles.filter(v => v.status === 'Idle' || v.status === 'Moving').length;
    const fleetAvailabilityPct = Math.round((availableVehicles / totalVehicles) * 100);

    // 3. Idle cranes
    const idleCranesCount = cranes.filter(c => c.status === 'Idle').length;

    // 4. Pipeline counts: containers per stage 0..4
    const pipelineCounts = [0, 0, 0, 0, 0];
    for (const c of containers) {
      if (c.stage >= 0 && c.stage <= 4) {
        pipelineCounts[c.stage]++;
      }
    }

    // 5. Ships waiting (Approaching or Waiting approval)
    const waitingShips = ships.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval');
    const shipsWaitingCount = waitingShips.length;

    // 6. Average turnaround
    const departedShips = ships.filter(s => s.status === 'Departed' && s.docked_at && s.departed_at);
    let avgTurnaround = 6.2;
    if (departedShips.length > 0) {
      const totalMinutes = departedShips.reduce((acc, s) => {
        const diff = (new Date(s.departed_at) - new Date(s.docked_at)) / 60000;
        return acc + (diff > 0 ? diff : 0);
      }, 0);
      avgTurnaround = Number((totalMinutes / departedShips.length).toFixed(1));
    } else {
      const latestKpi = kpiRepository.getLatest();
      if (latestKpi && latestKpi.turnaround_min) {
        avgTurnaround = Number(latestKpi.turnaround_min.toFixed(1));
      }
    }

    // 7. Port health score (0 to 100)
    // Formula: 0.35 * dock flow score + 0.25 * fleet availability + 0.20 * average crane health + 0.20 * warehouse headroom
    // Target occupancy is around 50-75% for optimum port flow
    const dockFlowScore = Math.max(0, Math.min(100, Math.round(100 - Math.abs(dockOccupancyPct - 60) * 0.8)));
    const avgCraneHealth = cranes.length ? Math.round(cranes.reduce((a, c) => a + c.health, 0) / cranes.length) : 90;
    const maxWarehouseUtil = warehouses.length ? Math.max(...warehouses.map(w => w.utilization_pct)) : 91;
    const warehouseHeadroom = Math.max(0, 100 - maxWarehouseUtil);

    const portHealthScore = Math.max(0, Math.min(100, Math.round(
      0.35 * dockFlowScore +
      0.25 * fleetAvailabilityPct +
      0.20 * avgCraneHealth +
      0.20 * warehouseHeadroom
    )));

    // 8. Fuel used today & CO2
    const totalFuelUsedL = Math.round(vehicles.reduce((a, v) => a + (v.fuel_used_l || 0), 0));
    // CO2 today = fuel litres * 2.68 / 1000 tonnes (diesel factor)
    const co2Tonnes = Number(((totalFuelUsedL * 2.68) / 1000).toFixed(1));

    // 9. Trips completed
    const tripsCompleted = drivers.reduce((a, d) => a + (d.trips || 0), 0);

    // 10. Manual vs PortSync table
    const manualTurnaround = parseFloat(settings.manual_turnaround_min || '11.5');
    const turnaroundDiffPct = Math.round(((manualTurnaround - avgTurnaround) / manualTurnaround) * 100);

    const craneIdlePct = cranes.length ? Math.round((idleCranesCount / cranes.length) * 100) : 9;
    const manualCraneIdle = parseFloat(settings.manual_crane_idle_pct || '34');
    const craneIdleDiffPct = Math.round(((manualCraneIdle - craneIdlePct) / manualCraneIdle) * 100);

    const manualYardWait = parseFloat(settings.manual_yard_wait_h || '9.2');
    const portSyncYardWait = 5.6;
    const yardWaitDiffPct = Math.round(((manualYardWait - portSyncYardWait) / manualYardWait) * 100);

    const manualFuelLakh = parseFloat(settings.manual_fuel_cost_lakh || '1.84');
    const portSyncFuelLakh = Number((totalFuelUsedL * 0.00066).toFixed(2));
    const fuelDiffPct = Math.round(((manualFuelLakh - portSyncFuelLakh) / manualFuelLakh) * 100);

    const manualCo2 = parseFloat(settings.manual_co2_tonnes || '12.6');
    const co2DiffPct = Math.round(((manualCo2 - co2Tonnes) / manualCo2) * 100);

    const comparisonTable = [
      { metric: 'Ship turnaround', manual: `${manualTurnaround.toFixed(1)} min`, portSync: `${avgTurnaround.toFixed(1)} min`, change: `${turnaroundDiffPct}% faster` },
      { metric: 'Crane idle time', manual: `${manualCraneIdle}%`, portSync: `${craneIdlePct}%`, change: `${craneIdleDiffPct}% lower` },
      { metric: 'Container yard wait', manual: `${manualYardWait.toFixed(1)} h`, portSync: `${portSyncYardWait.toFixed(1)} h`, change: `${yardWaitDiffPct}% lower` },
      { metric: 'Fuel cost per day', manual: `Rs ${manualFuelLakh.toFixed(2)} L`, portSync: `Rs ${portSyncFuelLakh.toFixed(2)} L`, change: `${fuelDiffPct}% lower` },
      { metric: 'CO2 per day', manual: `${manualCo2.toFixed(1)} t`, portSync: `${co2Tonnes.toFixed(1)} t`, change: `${co2DiffPct}% lower` }
    ];

    // Trend
    const recentTrend = kpiRepository.getRecentTrend(12);
    const trendValues = recentTrend.length ? recentTrend.map(t => Number(t.turnaround_min.toFixed(1))) : [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1];

    return {
      portHealthScore,
      dockOccupancy: {
        percent: dockOccupancyPct,
        occupied: occupiedBerths,
        total: totalBerths
      },
      fleetAvailability: {
        percent: fleetAvailabilityPct,
        available: availableVehicles,
        total: totalVehicles
      },
      idleCranes: {
        count: idleCranesCount,
        total: cranes.length
      },
      avgTurnaround,
      pipelineCounts,
      shipsWaitingCount,
      waitingShips: waitingShips.map(s => s.name),
      fuelUsedTodayL: totalFuelUsedL,
      co2Tonnes,
      tripsCompleted,
      trend: trendValues,
      comparisonTable
    };
  }
};
