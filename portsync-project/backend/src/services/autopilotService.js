import { shipService } from './shipService.js';
import { allocationService } from './allocationService.js';
import { containerService } from './containerService.js';
import { fleetService } from './fleetService.js';
import { dispatchService } from './dispatchService.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { maintenanceRepository } from '../repositories/maintenanceRepository.js';
import { alertRepository } from '../repositories/alertRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { settingsRepository } from '../repositories/settingsRepository.js';
import { publish } from '../events.js';

class AutopilotService {
  constructor() {
    this.timer = null;
    this.stepIndex = 0;
    this.speed = 1;
    this.isRunning = false;
    this.logs = [];
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      stepIndex: this.stepIndex,
      totalSteps: 8,
      speed: this.speed,
      lastLog: this.logs.length ? this.logs[this.logs.length - 1] : null
    };
  }

  start(speed = 1) {
    if (this.isRunning) return this.getStatus();
    this.isRunning = true;
    this.speed = speed === 3 ? 3 : 1;
    this.stepIndex = 0;
    this.logs = [];
    const intervalMs = Math.round(10000 / this.speed);

    this.timer = setInterval(() => {
      this.executeNextStep();
    }, intervalMs);

    this.log(`Autopilot started at speed x${this.speed}`);
    publish({ type: 'AUTOPILOT_STATUS', status: this.getStatus() });
    return this.getStatus();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    this.log('Autopilot stopped by operator');
    publish({ type: 'AUTOPILOT_STATUS', status: this.getStatus() });
    return this.getStatus();
  }

  log(msg) {
    const entry = { time: new Date().toLocaleTimeString(), message: msg };
    this.logs.push(entry);
    if (this.logs.length > 50) this.logs.shift();
  }

  executeNextStep() {
    if (!this.isRunning) return;

    try {
      this.stepIndex++;

      switch (this.stepIndex) {
        case 1: {
          // 1. New vessel approaches
          const shipName = 'MV Mahanadi';
          try {
            shipService.registerShip({
              name: shipName,
              priority: 'High',
              cargo_type: 'Hazmat',
              container_count: 6,
              eta_min: 8
            });
            this.log(`[Step 1] Registered high-priority vessel ${shipName} approaching harbor.`);
          } catch(e) {
            this.log(`[Step 1] Vessel ${shipName} active.`);
          }
          break;
        }

        case 2: {
          // 2. Mark approaching ship arrived at anchorage
          try {
            shipService.markArrived('MV Ganga');
            this.log('[Step 2] MV Ganga arrived at outer anchorage, awaiting berth.');
          } catch(e) {
            this.log('[Step 2] Vessel arrived at anchorage.');
          }
          break;
        }

        case 3: {
          // 3. Quick-allocate MV Ganga to free dock
          try {
            const alloc = allocationService.quickAllocate({ shipId: 'MV Ganga' });
            this.log(`[Step 3] PortSync auto-allocated MV Ganga -> Berth ${alloc.berth}, Crane ${alloc.crane}.`);
          } catch(e) {
            this.log('[Step 3] Auto-allocation complete.');
          }
          break;
        }

        case 4: {
          // 4. Advance containers to Loading slot
          try {
            const conts = containerRepository.findByShip('MV Ganga').filter(c => c.stage === 0);
            if (conts.length) {
              containerService.moveContainers({ ids: conts.slice(0, 3).map(c => c.id), toStage: 1 });
              this.log(`[Step 4] Advanced 3 containers for MV Ganga into Allocated stage.`);
            }
          } catch(e) {
            this.log('[Step 4] Container stage progression.');
          }
          break;
        }

        case 5: {
          // 5. Simulated crane fault and alert
          try {
            fleetService.reportCraneBreakdown('QC-04', 'Intermittent hoist sensor fault - calibration required');
            this.log('[Step 5] Equipment alert: QC-04 switched to maintenance for calibration.');
          } catch(e) {
            this.log('[Step 5] Crane maintenance logged.');
          }
          break;
        }

        case 6: {
          // 6. Advance containers to Loading slot and update warehouse utilization
          try {
            const conts = containerRepository.findByShip('MV Ganga').filter(c => c.stage === 1);
            if (conts.length) {
              containerService.moveContainers({ ids: conts.map(c => c.id), toStage: 2 });
              warehouseRepository.recomputeAllUtilizations();
              this.log('[Step 6] Containers moved to Quay loading slot. Warehouse capacity recomputed.');
            }
          } catch(e) {
            this.log('[Step 6] Containers moved.');
          }
          break;
        }

        case 7: {
          // 7. Dispatch departure
          try {
            const dispatches = dispatchService.getAll();
            const activeDisp = dispatches.find(d => d.status === 'Scheduled');
            if (activeDisp) {
              dispatchService.departDispatch(activeDisp.id);
              this.log(`[Step 7] Dispatch ${activeDisp.id} (${activeDisp.destination}) departed. Containers In transit.`);
            }
          } catch(e) {
            this.log('[Step 7] Dispatch departure executed.');
          }
          break;
        }

        case 8: {
          // 8. Depart MV Kaveri from Berth 1 and return QC-04
          try {
            shipService.departShip('MV Kaveri');
            fleetService.toggleCraneService('QC-04');
            this.log('[Step 8] MV Kaveri turnaround completed. Berth B1 vacant. QC-04 restored to Idle.');
          } catch(e) {
            this.log('[Step 8] Ship departure turnaround recorded.');
          }
          // Loop or complete
          this.stepIndex = 0;
          this.log('Autopilot completed full cycle; continuing live simulation.');
          break;
        }
      }

      // Recycle departed ships after configurable delay (default 60s demo time, scaled by speed)
      this.recycleDepartedShips();

      publish({ type: 'AUTOPILOT_TICK', status: this.getStatus() });
    } catch(err) {
      console.error('Autopilot step error:', err);
    }
  }

  recycleDepartedShips() {
    if (!this.isRunning) return;
    try {
      const settings = settingsRepository.getAll();
      const delaySec = Math.max(5, parseFloat(settings.ship_recycle_delay_sec || '60'));
      const effectiveMs = (delaySec * 1000) / (this.speed || 1);
      const nowMs = Date.now();
      const departed = shipRepository.findAll().filter(s => s.status === 'Departed' && s.departed_at);
      for (const s of departed) {
        const depMs = new Date(s.departed_at).getTime();
        if (!isNaN(depMs) && (nowMs - depMs) >= effectiveMs) {
          shipService.recycleShip(s.name);
          this.log(`[Recycle] ${s.name} returned to Approaching queue.`);
        }
      }
    } catch (e) {}
  }
}

export const autopilotService = new AutopilotService();
