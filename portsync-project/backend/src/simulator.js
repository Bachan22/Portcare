import { getDatabase } from './db/database.js';
import { vehicleRepository } from './repositories/vehicleRepository.js';
import { craneRepository } from './repositories/craneRepository.js';
import { shipRepository } from './repositories/shipRepository.js';
import { berthRepository } from './repositories/berthRepository.js';
import { alertRepository } from './repositories/alertRepository.js';
import { settingsRepository } from './repositories/settingsRepository.js';
import { kpiRepository } from './repositories/kpiRepository.js';
import { kpiService } from './services/kpiService.js';
import { shipService } from './services/shipService.js';
import { publish } from './events.js';
import { config } from './config.js';

let intervalId = null;
let tickCount = 0;

export function startSimulator() {
  if (intervalId) return;

  intervalId = setInterval(() => {
    try {
      tickCount++;
      const db = getDatabase();

      // Run vehicle & crane telemetry in a single transaction
      const updateTelemetry = db.transaction(() => {
        let changed = false;

        // 1. Vehicles that are Moving: reduce fuel by 0.5 - 1.2%, add fuel_used_l
        const vehicles = vehicleRepository.findAll(db);
        for (const v of vehicles) {
          if (v.status === 'Moving') {
            const fuelDrop = parseFloat((0.4 + Math.random() * 0.6).toFixed(1));
            const newFuel = Math.max(5, parseFloat((v.fuel_pct - fuelDrop).toFixed(1)));
            const fuelAdded = parseFloat((fuelDrop * 1.5).toFixed(1));
            vehicleRepository.update(v.id, {
              fuel_pct: newFuel,
              fuel_used_l: parseFloat(((v.fuel_used_l || 0) + fuelAdded).toFixed(1))
            }, db);
            changed = true;
          }
        }

        // 2. Nudge crane utilization slightly for Active/Idle cranes
        const cranes = craneRepository.findAll(db);
        for (const c of cranes) {
          if (c.status === 'Active') {
            const nudge = Math.floor(Math.random() * 3) - 1; // -1, 0, or +1
            const newUtil = Math.min(100, Math.max(60, c.utilization + nudge));
            if (newUtil !== c.utilization) {
              craneRepository.update(c.id, { utilization: newUtil }, db);
              changed = true;
            }
          }
        }

        // 2b. Check berth window overruns (once per allocation)
        const settings = settingsRepository.getAll(db);
        const maxMin = parseFloat(settings.berth_window_max || '7');
        const maxMs = maxMin * 60000;
        const berths = berthRepository.findAll(db);
        for (const b of berths) {
          if (b.status === 'Occupied' && b.ship_id) {
            const ship = shipRepository.findByName(b.ship_id, db);
            if (ship && ship.docked_at) {
              const dwellMs = Date.now() - new Date(ship.docked_at).getTime();
              if (dwellMs > maxMs) {
                const alloc = db.prepare('SELECT * FROM allocations WHERE ship_id = ? AND released_at IS NULL ORDER BY id DESC LIMIT 1').get(ship.name);
                if (alloc && !alloc.overrun_alerted) {
                  db.prepare('UPDATE allocations SET overrun_alerted = 1 WHERE id = ?').run(alloc.id);
                  alertRepository.create({
                    level: 'bd',
                    message: `Berth ${b.id} exceeded ${maxMin}-min window (${ship.name}).`,
                    created_at: new Date().toISOString(),
                    dismissed: 0
                  }, db);
                  changed = true;
                }
              }
            }
          }
        }

        return changed;
      });

      const changed = updateTelemetry();

      // 3. Append to kpi_history every 30 ticks (~2 minutes)
      if (tickCount % 30 === 0) {
        const kpis = kpiService.computeKpis();
        kpiRepository.add({
          turnaround_min: kpis.avgTurnaround,
          health_score: kpis.portHealthScore,
          recorded_at: new Date().toISOString()
        }, db);
      }

      // 4. Autoflow if enabled: auto-complete docked ships after realistic time
      if (config.simulateAutoflow) {
        const dockedShips = shipRepository.findAll(db).filter(s => s.status === 'Docked' && s.docked_at);
        for (const ship of dockedShips) {
          const dockedDurationMs = Date.now() - new Date(ship.docked_at).getTime();
          // Auto-depart if docked for more than 10 minutes (600,000 ms) in simulation
          if (dockedDurationMs > 600000) {
            shipService.departShip(ship.name);
          }
        }
      }

      if (changed) {
        publish({ type: 'TELEMETRY_UPDATE', entity: 'telemetry' });
      }
    } catch (err) {
      console.error('Simulator tick error:', err.message);
    }
  }, 4000);
}

export function stopSimulator() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}
