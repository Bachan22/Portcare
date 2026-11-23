import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { kpiService } from './kpiService.js';

export const twinService = {
  getTwinSnapshot() {
    const berths = berthRepository.findAll();
    const cranes = craneRepository.findAll();
    const vehicles = vehicleRepository.findAll();
    const ships = shipRepository.findAll();

    const dockedShips = ships.filter(s => s.status === 'Docked');
    const queuedShips = ships.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval');

    return {
      berths: berths.map(b => ({
        id: b.id,
        status: b.status,
        ship: b.ship_id || '-'
      })),
      dockedShips: dockedShips.map(s => ({
        id: s.id,
        name: s.name,
        berth: s.berth_id,
        cargo: s.cargo_type,
        priority: s.priority
      })),
      cranes: cranes.map(c => ({
        id: c.id,
        status: c.status,
        health: c.health,
        distance_m: c.distance_m,
        utilization: c.utilization
      })),
      queuedShips: queuedShips.map(s => ({
        id: s.id,
        name: s.name,
        status: s.status,
        priority: s.priority,
        eta: s.eta_min
      })),
      trucks: vehicles.map(v => ({
        id: v.id,
        status: v.status,
        fuel: v.fuel_pct,
        health: v.health_pct,
        distance: v.distance_km
      }))
    };
  },

  calculateScenario({ cranesDown = 0, extraShips = 0 }) {
    const cd = Math.max(0, parseInt(cranesDown, 10) || 0);
    const xs = Math.max(0, parseInt(extraShips, 10) || 0);
    const kpis = kpiService.computeKpis();
    const baseTurnaround = kpis.avgTurnaround || 6.2;

    // Formulas from twin3d.js / specs:
    // without PortSync: turn + .85*cd + .55*xs + .2*cd*xs
    // with PortSync:    turn + .3*cd + .2*xs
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
  }
};
