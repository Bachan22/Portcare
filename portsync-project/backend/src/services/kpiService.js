import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { maintenanceRepository } from '../repositories/maintenanceRepository.js';
import { kpiRepository } from '../repositories/kpiRepository.js';
import { settingsRepository } from '../repositories/settingsRepository.js';

export const kpiService = {
  getHealthBand(score) {
    if (score >= 85) return 'Good';
    if (score >= 70) return 'Watch';
    return 'At risk';
  },

  computeBerthWindows(berths, ships, settings) {
    const minMin = parseFloat(settings.berth_window_min || '5');
    const maxMin = parseFloat(settings.berth_window_max || '7');
    const minSec = minMin * 60;
    const maxSec = maxMin * 60;
    const shipMap = new Map(ships.map(s => [s.name, s]));
    const nowMs = Date.now();

    const windows = {};
    for (const b of berths) {
      if (b.status === 'Occupied' && b.ship_id) {
        const s = shipMap.get(b.ship_id);
        const dockedAtMs = s && s.docked_at ? new Date(s.docked_at).getTime() : nowMs;
        const dwellSeconds = Math.max(0, Math.floor((nowMs - dockedAtMs) / 1000));
        let windowState = 'on_track';
        if (dwellSeconds > maxSec) windowState = 'overrun';
        else if (dwellSeconds >= minSec) windowState = 'closing';
        windows[b.id] = { dwell_seconds: dwellSeconds, window_state: windowState, docked_at: s?.docked_at || null };
      } else {
        windows[b.id] = { dwell_seconds: 0, window_state: null, docked_at: null };
      }
    }
    return { windows, minMin, maxMin };
  },

  computeImpact(avgTurnaround, cranes, totalFuelUsedL, co2Tonnes, settings) {
    const manualTurnaround = parseFloat(settings.manual_turnaround_min || '11.5');
    const turnaroundDiff = Number((manualTurnaround - avgTurnaround).toFixed(1));
    const turnaroundDiffPct = manualTurnaround > 0 ? Math.round((turnaroundDiff / manualTurnaround) * 100) : 0;

    const idleCranesCount = cranes.filter(c => c.status === 'Idle').length;
    const craneIdlePct = cranes.length ? Math.round((idleCranesCount / cranes.length) * 100) : 0;
    const manualCraneIdle = parseFloat(settings.manual_crane_idle_pct || '34');
    const craneIdleDiff = Number((manualCraneIdle - craneIdlePct).toFixed(1));
    const craneIdleDiffPct = manualCraneIdle > 0 ? Math.round((craneIdleDiff / manualCraneIdle) * 100) : 0;

    const manualYardWait = parseFloat(settings.manual_yard_wait_h || '9.2');
    const portSyncYardWait = 5.6;
    const yardWaitDiff = Number((manualYardWait - portSyncYardWait).toFixed(1));
    const yardWaitDiffPct = manualYardWait > 0 ? Math.round((yardWaitDiff / manualYardWait) * 100) : 0;

    const manualFuelLakh = parseFloat(settings.manual_fuel_cost_lakh || '1.84');
    const portSyncFuelLakh = Number((totalFuelUsedL * 0.00066).toFixed(2));
    const fuelDiff = Number((manualFuelLakh - portSyncFuelLakh).toFixed(2));
    const fuelDiffPct = manualFuelLakh > 0 ? Math.round((fuelDiff / manualFuelLakh) * 100) : 0;

    const manualCo2 = parseFloat(settings.manual_co2_tonnes || '12.6');
    const co2Diff = Number((manualCo2 - co2Tonnes).toFixed(1));
    const co2DiffPct = manualCo2 > 0 ? Math.round((co2Diff / manualCo2) * 100) : 0;

    return [
      {
        key: 'turnaround',
        metric: 'Ship turnaround',
        manual: `${manualTurnaround.toFixed(1)} min`,
        portSync: `${avgTurnaround.toFixed(1)} min`,
        difference: `${turnaroundDiff > 0 ? '-' : '+'}${Math.abs(turnaroundDiff)} min`,
        changePct: turnaroundDiffPct,
        change: `${turnaroundDiffPct >= 0 ? turnaroundDiffPct + '% faster' : Math.abs(turnaroundDiffPct) + '% slower'}`
      },
      {
        key: 'crane_idle',
        metric: 'Crane idle time',
        manual: `${manualCraneIdle}%`,
        portSync: `${craneIdlePct}%`,
        difference: `${craneIdleDiff > 0 ? '-' : '+'}${Math.abs(craneIdleDiff)}%`,
        changePct: craneIdleDiffPct,
        change: `${craneIdleDiffPct >= 0 ? craneIdleDiffPct + '% lower' : Math.abs(craneIdleDiffPct) + '% higher'}`
      },
      {
        key: 'yard_wait',
        metric: 'Container yard wait',
        manual: `${manualYardWait.toFixed(1)} h`,
        portSync: `${portSyncYardWait.toFixed(1)} h`,
        difference: `-${yardWaitDiff} h`,
        changePct: yardWaitDiffPct,
        change: `${yardWaitDiffPct}% lower`
      },
      {
        key: 'fuel_cost',
        metric: 'Fuel cost per day',
        manual: `Rs ${manualFuelLakh.toFixed(2)} L`,
        portSync: `Rs ${portSyncFuelLakh.toFixed(2)} L`,
        difference: `${fuelDiff >= 0 ? '-' : '+'}Rs ${Math.abs(fuelDiff).toFixed(2)} L`,
        changePct: fuelDiffPct,
        change: `${fuelDiffPct >= 0 ? fuelDiffPct + '% lower' : Math.abs(fuelDiffPct) + '% higher'}`
      },
      {
        key: 'co2',
        metric: 'CO2 per day',
        manual: `${manualCo2.toFixed(1)} t`,
        portSync: `${co2Tonnes.toFixed(1)} t`,
        difference: `${co2Diff >= 0 ? '-' : '+'}${Math.abs(co2Diff)} t`,
        changePct: co2DiffPct,
        change: `${co2DiffPct >= 0 ? co2DiffPct + '% lower' : Math.abs(co2DiffPct) + '% higher'}`
      }
    ];
  },

  getActions() {
    const ships = shipRepository.findAll();
    const warehouses = warehouseRepository.recomputeAllUtilizations();
    const dispatches = dispatchRepository.findAll();
    const cranes = craneRepository.findAll();
    const vehicles = vehicleRepository.findAll();
    const containers = containerRepository.findAll();

    const actions = [];

    // 1. Waiting ships (High priority first)
    const prioWeight = { High: 3, Medium: 2, Low: 1 };
    const waitingShips = ships
      .filter(s => s.status === 'Waiting approval' || s.status === 'Approaching')
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Waiting approval' ? -1 : 1;
        return (prioWeight[b.priority] || 0) - (prioWeight[a.priority] || 0);
      });

    for (const s of waitingShips) {
      const cnt = containers.filter(c => c.ship_id === s.name && c.direction !== 'export').length;
      actions.push({
        id: `ship-${s.name}`,
        rank: s.status === 'Waiting approval' ? 100 : 85,
        category: 'ship',
        severity: s.priority === 'High' ? 'bd' : 'wa',
        title: `${s.name} (${s.priority})`,
        detail: `${cnt} ${s.cargo_type} containers · ${s.status === 'Approaching' ? `ETA ${s.eta_min} min` : 'At anchorage, ready'}`,
        actionLabel: 'Allocate',
        actionType: 'pick',
        actionTarget: s.name
      });
    }

    // 2. Near-capacity warehouses (>= 85%)
    for (const w of warehouses) {
      if (w.utilization_pct >= 85) {
        actions.push({
          id: `wh-${w.id}`,
          rank: 90,
          category: 'warehouse',
          severity: 'bd',
          title: `${w.name} at ${w.utilization_pct}% capacity`,
          detail: `Divert new cargo to lower-utilization yards`,
          actionLabel: 'View yards',
          actionType: 'nav',
          actionTarget: '#warehouse'
        });
      }
    }

    // 3. Delayed dispatches
    for (const d of dispatches) {
      if (d.status === 'Delayed') {
        actions.push({
          id: `disp-${d.id}`,
          rank: 88,
          category: 'dispatch',
          severity: 'bd',
          title: `Dispatch ${d.id} delayed`,
          detail: `${d.mode} to ${d.destination} (${d.container_count} boxes)`,
          actionLabel: 'Mark departed',
          actionType: 'dd',
          actionTarget: d.id
        });
      }
    }

    // 4. Vehicles with low fuel (< 35%) or Maintenance
    for (const v of vehicles) {
      if (v.fuel_pct < 35) {
        actions.push({
          id: `veh-fuel-${v.id}`,
          rank: 75,
          category: 'vehicle',
          severity: 'wa',
          title: `${v.id} low fuel (${Math.round(v.fuel_pct)}%)`,
          detail: `Status: ${v.status} · Health ${Math.round(v.health_pct)}%`,
          actionLabel: 'Refuel',
          actionType: 'rf',
          actionTarget: v.id
        });
      } else if (v.status === 'Maintenance' || v.health_pct < 65) {
        actions.push({
          id: `veh-svc-${v.id}`,
          rank: 70,
          category: 'vehicle',
          severity: 'wa',
          title: `${v.id} ${v.status === 'Maintenance' ? 'in service' : 'low health'}`,
          detail: `Health ${Math.round(v.health_pct)}% · Fuel ${Math.round(v.fuel_pct)}%`,
          actionLabel: v.status === 'Maintenance' ? 'Return to service' : 'Send to service',
          actionType: 'tt',
          actionTarget: v.id
        });
      }
    }

    // 5. Cranes in Maintenance or low health
    for (const c of cranes) {
      if (c.status === 'Maintenance' || c.health < 70) {
        actions.push({
          id: `crane-${c.id}`,
          rank: 72,
          category: 'crane',
          severity: 'wa',
          title: `${c.id} ${c.status === 'Maintenance' ? 'in maintenance' : 'low health'}`,
          detail: `Health ${c.health}% · Utilization ${c.utilization}%`,
          actionLabel: c.status === 'Maintenance' ? 'Return to service' : 'Send to service',
          actionType: 'tc',
          actionTarget: c.id
        });
      }
    }

    return actions
      .map(act => ({
        ...act,
        action: act.action || act.actionType,
        target: act.target !== undefined ? act.target : act.actionTarget,
        buttonText: act.buttonText || act.actionLabel
      }))
      .sort((a, b) => b.rank - a.rank);
  },

  getInsights(berths, cranes, vehicles, warehouses, ships) {
    const insights = [];
    const waiting = ships.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval');
    const idleCranes = cranes.filter(c => c.status === 'Idle');
    const vacantBerths = berths.filter(b => b.status === 'Vacant');

    if (waiting.length > 0) {
      const highPrio = waiting.filter(s => s.priority === 'High');
      insights.push({
        level: 'ok',
        message: `${waiting.length} ship(s) in queue (${highPrio.length} high priority). ${vacantBerths.length} vacant berth(s) and ${idleCranes.length} idle crane(s) ready for allocation.`
      });
    } else {
      insights.push({
        level: 'ok',
        message: `All arriving ships are berthed or departed. ${idleCranes.length} crane(s) on standby.`
      });
    }

    const maintCranes = cranes.filter(c => c.status === 'Maintenance' || c.health < 70);
    if (maintCranes.length > 0) {
      insights.push({
        level: 'wa',
        message: `Equipment watch: ${maintCranes.map(c => `${c.id} (${c.health}% health)`).join(', ')} offline or degraded.`
      });
    }

    const lowFuelVeh = vehicles.filter(v => v.fuel_pct < 40);
    if (lowFuelVeh.length > 0) {
      insights.push({
        level: 'wa',
        message: `Fuel alert: ${lowFuelVeh.map(v => `${v.id} (${Math.round(v.fuel_pct)}%)`).join(', ')} below 40% fuel threshold.`
      });
    }

    const hotWh = warehouses.filter(w => w.utilization_pct >= 85);
    if (hotWh.length > 0) {
      insights.push({
        level: 'bd',
        message: `Capacity alert: ${hotWh.map(w => `${w.name} (${w.utilization_pct}%)`).join(', ')} near capacity.`
      });
    }

    return insights;
  },

  computeKpis() {
    const berths = berthRepository.findAll();
    const cranes = craneRepository.findAll();
    const vehicles = vehicleRepository.findAll();
    const drivers = driverRepository.findAll();
    const warehouses = warehouseRepository.recomputeAllUtilizations();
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

    // 4. Pipeline counts: import containers per stage 0..4 (export isolated)
    const pipelineCounts = [0, 0, 0, 0, 0];
    let exportedContainers = 0;
    for (const c of containers) {
      if (c.direction === 'export') {
        if (c.export_stage === 'exported') exportedContainers++;
        continue;
      }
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

    // 7. Port health score & band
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
    const healthBand = this.getHealthBand(portHealthScore);

    // 8. Fuel & CO2
    const totalFuelUsedL = Math.round(vehicles.reduce((a, v) => a + (v.fuel_used_l || 0), 0));
    const co2Tonnes = Number(((totalFuelUsedL * 2.68) / 1000).toFixed(1));

    // 9. Trips completed
    const tripsCompleted = drivers.reduce((a, d) => a + (d.trips || 0), 0);

    // 10. Impact comparison table
    const comparisonTable = this.computeImpact(avgTurnaround, cranes, totalFuelUsedL, co2Tonnes, settings);

    // 11. Berth window timers
    const { windows: berthWindows, minMin: berthWindowMin, maxMin: berthWindowMax } = this.computeBerthWindows(berths, ships, settings);

    // 12. Trend
    const recentTrend = kpiRepository.getRecentTrend(12);
    const trendValues = recentTrend.length ? recentTrend.map(t => Number(t.turnaround_min.toFixed(1))) : [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1];

    // 13. Real-data insights
    const insights = this.getInsights(berths, cranes, vehicles, warehouses, ships);

    return {
      portHealthScore,
      healthBand,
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
      exportedContainers,
      shipsWaitingCount,
      waitingShips: waitingShips.map(s => s.name),
      fuelUsedTodayL: totalFuelUsedL,
      co2Tonnes,
      tripsCompleted,
      trend: trendValues,
      comparisonTable,
      berthWindows,
      berthWindowMin,
      berthWindowMax,
      insights
    };
  },

  getImpact() {
    const kpis = this.computeKpis();
    return {
      measuredAt: new Date().toISOString(),
      avgTurnaround: kpis.avgTurnaround,
      fuelUsedTodayL: kpis.fuelUsedTodayL,
      co2Tonnes: kpis.co2Tonnes,
      rows: kpis.comparisonTable
    };
  }
};
