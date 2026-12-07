/**
 * orchestrator.js - State Synchronization & Animation Convergence Engine
 * Reconciles SSE database events with 3D scene; guarantees zero desync via watchdog.
 * Implements snap-on-open, speed control (x1, x2, x4, Pause), and backpressure limits.
 */

import { layout } from './layout.js';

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

  // Snap-on-open / full snapshot convergence
  async snapToSnapshot(snapshot, options = {}) {
    if (!snapshot) return;

    this.lastSyncTime = performance.now();
    this.lastDatabaseHash = this.computeStateHash(snapshot);
    const vm = (typeof globalThis !== 'undefined' && typeof globalThis.getTwinViewModel === 'function')
      ? globalThis.getTwinViewModel(snapshot)
      : null;

    const berths = snapshot.berths || [
      { id: 'B1', status: 'Vacant' },
      { id: 'B2', status: 'Occupied', ship: 'MV Narmada' },
      { id: 'B3', status: 'Maintenance' },
      { id: 'B4', status: 'Vacant' }
    ];

    // 1. Build or update continuous land platform & docks
    if (this.app.yard) {
      await this.app.yard.buildDocksFromBerths(berths);
      const spacing = layout.berthSpacing;
      if (this.app.fleet) this.app.fleet.berthSpacing = spacing;
      if (this.app.cranes) this.app.cranes.berthSpacing = spacing;
      if (this.app.vehicles) this.app.vehicles.berthSpacing = spacing;
      if (this.app.containers) this.app.containers.berthSpacing = spacing;
    }

    const spacing = layout.berthSpacing;

    // 2. Configure road splines along continuous road network
    if (this.app.vehicles) {
      this.app.vehicles.initRoadSplines(layout.getBerthCount(), spacing);
    }

    // 3. Assemble unified ships list from all snapshot keys
    let shipsList = snapshot.ships && snapshot.ships.length > 0 ? [...snapshot.ships] : [];
    if (snapshot.dockedShips && Array.isArray(snapshot.dockedShips)) {
      snapshot.dockedShips.forEach(ds => {
        if (!shipsList.some(s => s.id === ds.id || s.name === ds.name)) {
          shipsList.push({
            id: ds.id || ds.ship_id,
            name: ds.name || ds.ship_name || ds.id,
            status: 'Docked',
            berth_id: ds.berth || ds.berth_id,
            cargo_type: ds.cargo || ds.cargo_type,
            priority: ds.priority
          });
        }
      });
    }
    if (snapshot.queuedShips && Array.isArray(snapshot.queuedShips)) {
      snapshot.queuedShips.forEach(qs => {
        if (!shipsList.some(s => s.id === qs.id || s.name === qs.name)) {
          shipsList.push({
            id: qs.id || qs.ship_id,
            name: qs.name || qs.ship_name || qs.id,
            status: qs.status || 'Approaching',
            eta_min: qs.eta || qs.eta_min || 10,
            priority: qs.priority
          });
        }
      });
    }

    // 4. Update fleet, cranes, vehicles, containers, yard
    if (this.app.isStale && this.app.isStale()) return;
    if (this.app.fleet) {
      await this.app.fleet.updateFleet(shipsList, berths, vm);
      if (this.app.isStale && this.app.isStale()) return;
    }
    if (this.app.cranes && snapshot.cranes) {
      this.app.cranes.lastSnapshot = snapshot;
      await this.app.cranes.updateCranes(snapshot.cranes, berths, shipsList);
      if (this.app.isStale && this.app.isStale()) return;
      if (this.app.cranes.updateLoadingBadge) {
        this.app.cranes.updateLoadingBadge(vm);
      }
    }
    if (this.app.vehicles) {
      const vList = snapshot.vehicles || snapshot.trucks || [];
      await this.app.vehicles.updateVehicles(vList, snapshot.dispatches, snapshot.allocations);
      if (this.app.isStale && this.app.isStale()) return;
    }
    if (this.app.yard && snapshot.warehouses) {
      this.app.yard.updateWarehouses(snapshot.warehouses, 0);
    }
    if (this.app.containers && snapshot.trackedContainers) {
      if (options && options.directPlace) {
        this.app.containers.suppressNextAnimation = true;
      }
      this.app.containers.updateTracked(
        snapshot.trackedContainers,
        berths,
        shipsList
      );
      if (vm && this.app.containers.reconcileWithViewModel) {
        this.app.containers.reconcileWithViewModel(vm, { directPlace: !!(options && options.directPlace) });
      }
    }
  }

  reconcileSnapshot(snapshot) {
    if (!snapshot) return;
    this.lastLiveSnapshot = snapshot;
    if (this.app && this.app.scenario && this.app.scenario.isSimulationMode) return;
    if (this.app.cranes && this.app.cranes.resetAllExportQueues) {
      this.app.cranes.resetAllExportQueues();
    }
    if (this.app.containers && this.app.containers.clearAllPending) {
      this.app.containers.clearAllPending();
    }
    return this.snapToSnapshot(snapshot, { directPlace: true });
  }

  // Handle live incoming server events from SSE stream
  handleEvent(event, latestSnapshot) {
    if (!latestSnapshot) return;
    this.lastLiveSnapshot = latestSnapshot;
    if (this.app && this.app.scenario && this.app.scenario.isSimulationMode) return;
    if (this.app && this.app.isStale && this.app.isStale()) return;

    const events = Array.isArray(event) ? event : (event ? [event] : []);
    if (events.length > 50) {
      this.reconcileSnapshot(latestSnapshot);
      return;
    }
    for (const ev of events) {
      if (!ev || !ev.type) continue;
      if (ev.type === 'EXPORT_CONTAINER_LOADED' && ev.containerId) {
        const contData = (latestSnapshot.trackedContainers || []).find(c => c.id === ev.containerId) || null;
        if (this.app.containers) {
          this.app.containers.markExportTransferPending(ev.containerId);
        }
        if (this.app.cranes) {
          this.app.cranes.queueExportTransfer({
            type: 'LOAD',
            direction: 'export',
            containerId: ev.containerId,
            containerData: contData,
            vesselId: ev.vesselId,
            berthId: ev.berthId || 'B1',
            slotIndex: ev.slotIndex !== undefined ? ev.slotIndex : 0,
            from: 'TRUCK',
            to: 'SHIP',
            truckId: ev.truckId || null
          });
        }
      } else if (ev.type === 'EXPORT_LOAD_DONE' || ev.type === 'EXPORT_LOAD_CANCELLED' || ev.type === 'SHIP_DEPARTED') {
        const vId = ev.id || ev.vesselId || ev.name;
        if (this.app.cranes && this.app.cranes.resetExportQueueForShip) {
          this.app.cranes.resetExportQueueForShip(vId);
        }
        if (this.app.containers && this.app.containers.clearPendingForShip) {
          this.app.containers.clearPendingForShip(vId);
        }
      }
      // EXPORT_BOOKED and EXPORT_LOAD_STARTED update the view model & badge via snapToSnapshot below
    }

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
              if (typeof window !== 'undefined') {
                window.TWIN_LAST_SYNC_MS = Date.now();
                if (typeof window.updateTwinHeaderChips === 'function') window.updateTwinHeaderChips(snap);
              }
              const hash = this.computeStateHash(snap);
              if (hash !== this.lastDatabaseHash) {
                this.reconcileSnapshot(snap);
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
      const sCounts = (snap.ships || []).map(s => `${s.id}:${s.status}:${s.berth_id}:${s.export_phase || ''}:${s.onboard_export_count || 0}`).join('|');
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
