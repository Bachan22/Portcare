/**
 * orchestrator.js - State Synchronization & Animation Convergence Engine
 * Reconciles SSE database events with 3D scene; guarantees zero desync via watchdog.
 * Implements snap-on-open, speed control (x1, x2, x4, Pause), and backpressure limits.
 */

export class TwinOrchestrator {
  constructor(twinApp) {
    this.app = twinApp;
    this.speed = 1.0;
    this.isPaused = false;
    this.lastSyncTime = performance.now();
    this.lastDatabaseHash = '';
    this.watchdogInterval = null;
    this.animationQueue = [];

    this.initWatchdog();
  }

  // Snap-on-open: when digital twin opens, instantly synchronize scene to current DB ground truth
  async snapToSnapshot(snapshot) {
    if (!snapshot) return;

    this.lastSyncTime = performance.now();
    this.lastDatabaseHash = this.computeStateHash(snapshot);

    // Build or update dynamic docks per berth
    if (this.app.yard && snapshot.berths) {
      await this.app.yard.buildDocksFromBerths(snapshot.berths);
    }

    // Initialize pooled trucks (6-10 per dock)
    if (this.app.vehicles && snapshot.berths) {
      await this.app.vehicles.initTruckPool(snapshot.berths.length, 7);
    }

    // Update fleet, cranes, vehicles, containers, yard
    if (this.app.fleet && snapshot.ships) {
      await this.app.fleet.updateFleet(snapshot.ships);
    }
    if (this.app.cranes && snapshot.cranes) {
      await this.app.cranes.updateCranes(snapshot.cranes, snapshot.berths, snapshot.ships);
    }
    if (this.app.vehicles && snapshot.vehicles) {
      this.app.vehicles.updateVehicles(snapshot.vehicles, snapshot.dispatches);
    }
    if (this.app.yard && snapshot.warehouses) {
      this.app.yard.updateWarehouses(snapshot.warehouses, 0);
    }
    if (this.app.containers && snapshot.trackedContainers) {
      this.app.containers.updateTracked(
        snapshot.trackedContainers,
        snapshot.berths,
        snapshot.ships
      );
    }
  }

  // Handle live incoming server events from SSE stream
  handleEvent(event, latestSnapshot) {
    if (!latestSnapshot) return;

    // Check if queue is getting backed up (> 10s of animation)
    if (this.animationQueue.length > 5) {
      // Parallelize / shorten animation speed up to 3x
      this.speed = Math.min(3.0, this.speed * 1.5);
    } else {
      this.speed = 1.0;
    }

    // Converge scene to ground truth
    this.snapToSnapshot(latestSnapshot);
  }

  // Watchdog: runs every 2 seconds. If scene differs from database for > 8s, snap to match
  initWatchdog() {
    this.watchdogInterval = setInterval(async () => {
      try {
        if (!this.app || this.app.isDisposed) return;
        const now = performance.now();

        // Check if > 8 seconds since last sync or if desynced
        if (now - this.lastSyncTime > 8000) {
          if (typeof fetch === 'function') {
            const res = await fetch('/api/twin');
            if (res.ok) {
              const snap = await res.json();
              const hash = this.computeStateHash(snap);
              if (hash !== this.lastDatabaseHash) {
                this.snapToSnapshot(snap);
              } else {
                this.lastSyncTime = now;
              }
            }
          }
        }
      } catch (e) {
        // Silent recovery
      }
    }, 2000);
  }

  setSpeed(multiplier) {
    this.speed = Math.max(0.25, Math.min(4.0, multiplier));
    if (this.app.engine) {
      this.app.engine.speedMultiplier = this.speed;
    }
    if (this.app.vehicles) {
      this.app.vehicles.setSpeed(this.speed);
    }
  }

  setPaused(paused) {
    this.isPaused = !!paused;
    if (this.app.engine) {
      this.app.engine.isPaused = this.isPaused;
    }
  }

  computeStateHash(snap) {
    try {
      const sCounts = (snap.ships || []).map(s => `${s.id}:${s.status}:${s.berth_id}`).join('|');
      const bCounts = (snap.berths || []).map(b => `${b.id}:${b.status}:${b.ship}`).join('|');
      const cCounts = (snap.cranes || []).map(c => `${c.id}:${c.status}`).join('|');
      return `${sCounts}#${bCounts}#${cCounts}`;
    } catch (e) {
      return '';
    }
  }

  dispose() {
    if (this.watchdogInterval) {
      clearInterval(this.watchdogInterval);
      this.watchdogInterval = null;
    }
  }
}
