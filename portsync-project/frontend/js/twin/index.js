/**
 * index.js - Master Coordinator for PortSync 3D Digital Twin
 * Assembles all subsystems, manages lifecycle, and handles WebGL fallbacks.
 */

import { TwinEngine } from './engine.js';
import { TwinAssets } from './assets.js';
import { PortYard } from './yard.js';
import { HarbourWater } from './water.js';
import { ContainerManager } from './containers.js';
import { ShipFleet } from './ships.js';
import { CraneFleet } from './cranes.js';
import { VehicleFleet } from './vehicles.js';
import { TwinOrchestrator } from './orchestrator.js';
import { TwinPicker } from './picking.js';
import { TwinInspector } from './inspector.js';
import { TwinScenario } from './scenario.js';
import { TwinUI } from './ui.js';
import { modelLibrary } from './modelLibrary.js';

let currentTwinInstance = null;
let currentMountToken = 0;

export class PortSyncDigitalTwin {
  constructor(containerEl, mountToken) {
    this.container = containerEl;
    this.mountToken = mountToken || ++currentMountToken;
    this.isDisposed = false;
    this.isReady = false;
    this.timeSec = 0;
    this.subsystemErrors = Object.create(null);
    this.subsystemLogAt = Object.create(null);
    this.disabledSubsystems = new Set();
    this.frameTaskQueue = [];
    this.frameWatchdogTimer = null;
    this.watchdogRestartAttempted = false;
    this.partialModeBanner = null;
    this.reconnectingBanner = null;

    this.init();
  }

  isStale() {
    return this.isDisposed || this.mountToken !== currentMountToken;
  }

  async init() {
    try {
      // 1. WebGL Engine
      this.engine = new TwinEngine(this.container, {
        onUpdate: (dt, now, realTimeSec) => this.onFrameUpdate(dt, now, realTimeSec),
        onContextLost: () => this.handleContextLost(),
        onContextRestored: () => this.handleContextRestored()
      });
      this.engine.onTierChange = (tier) => {
        if (this.water) this.water.setQualityTier(tier);
        if (this.fleet) this.fleet.setQualityTier(tier);
        if (this.cranes && this.cranes.setQualityTier) this.cranes.setQualityTier(tier);
      };

      // 2. Procedural Assets
      this.assets = new TwinAssets();

      // 3. Yard Infrastructure & Water
      this.yard = new PortYard(this.engine.scene, this.assets);
      this.water = new HarbourWater(this.engine.scene);

      // 4. Instanced Containers
      this.containers = new ContainerManager(this.engine.scene, this.assets, this);

      // 5. Fleets & Cranes
      this.fleet = new ShipFleet(this.engine.scene, this.assets, this);
      this.cranes = new CraneFleet(this.engine.scene, this.assets, this);
      this.vehicles = new VehicleFleet(this.engine.scene, this.assets);

      // 6. Interaction & UI
      this.inspector = new TwinInspector(this);
      this.picking = new TwinPicker(this);
      this.scenario = new TwinScenario(this);
      this.ui = new TwinUI(this);

      // 7. Orchestrator
      this.orchestrator = new TwinOrchestrator(this);

      // Register singleton reference immediately so rapid tab switches & live events see this instance
      currentTwinInstance = this;
      window.PORT_TWIN = this;

      if (this.isStale()) {
        this.dispose();
        return;
      }

      this.startFrameWatchdog();

      // 8. Non-blocking Initial Data Fetch & Reconcile
      this.loadInitialState();

      // Cinematic fly-in (if motion preferred)
      this.playOpeningFlyIn();
    } catch (err) {
      console.error('PortSync 3D Digital Twin initialization failed:', err);
      this.renderFallbackCard(err.message);
    }
  }

  async loadInitialState() {
    try {
      const res = await fetch('/api/twin');
      if (this.isStale()) return;
      if (res.ok) {
        const snap = await res.json();
        if (this.isStale()) return;
        if (typeof window !== 'undefined') {
          window.TWIN_LAST_SYNC_MS = Date.now();
          window.TWIN_SYNCING = false;
          if (typeof window.updateTwinHeaderChips === 'function') window.updateTwinHeaderChips(snap);
          if (typeof window.updateTwinLiveSyncBadge === 'function') window.updateTwinLiveSyncBadge();
        }
        await this.orchestrator.reconcileSnapshot(snap);
        if (this.isStale()) return;
        this.isReady = true;
      }
    } catch (e) {
      console.warn('Initial twin snapshot fetch failed:', e);
    }
  }

  enqueueFrameTask(fn) {
    if (typeof fn === 'function' && !this.isDisposed) {
      this.frameTaskQueue.push(fn);
    }
  }

  runSubsystem(name, fn) {
    if (this.disabledSubsystems.has(name)) return;
    try {
      fn();
      this.subsystemErrors[name] = 0;
    } catch (err) {
      const now = performance.now();
      const last = this.subsystemLogAt[name] || 0;
      if (last === 0 || (now - last) >= 5000) {
        this.subsystemLogAt[name] = now;
        console.error(`[TwinSubsystem:${name}]`, err);
      }
      this.subsystemErrors[name] = (this.subsystemErrors[name] || 0) + 1;
      if (this.subsystemErrors[name] >= 30) {
        this.disabledSubsystems.add(name);
        console.warn(`[TwinSubsystem:${name}] Disabled after 30 consecutive frame errors.`);
        this.showPartialModeBanner();
      }
    }
  }

  showPartialModeBanner() {
    if (typeof document === 'undefined' || !this.container) return;
    if (!this.partialModeBanner) {
      const el = document.createElement('div');
      el.id = 'twin-partial-mode-banner';
      el.textContent = '3D partial mode';
      el.style.cssText = 'position:absolute;top:56px;right:16px;z-index:26;background:rgba(120,53,15,0.9);border:1px solid #f59e0b;color:#fde68a;padding:4px 10px;border-radius:6px;font-size:11px;font-weight:600;pointer-events:none;';
      this.container.appendChild(el);
      this.partialModeBanner = el;
    }
  }

  setReconnectingBanner(visible) {
    if (typeof document === 'undefined' || !this.container) return;
    if (visible) {
      if (!this.reconnectingBanner) {
        const el = document.createElement('div');
        el.id = 'twin-reconnecting-banner';
        el.textContent = 'Reconnecting 3D view';
        el.style.cssText = 'position:absolute;top:56px;left:16px;z-index:26;background:rgba(15,23,42,0.92);border:1px solid #38bdf8;color:#bae6fd;padding:5px 12px;border-radius:6px;font-size:11.5px;font-weight:600;pointer-events:none;';
        this.container.appendChild(el);
        this.reconnectingBanner = el;
      }
      this.reconnectingBanner.style.display = 'block';
    } else if (this.reconnectingBanner) {
      this.reconnectingBanner.style.display = 'none';
    }
  }

  startFrameWatchdog() {
    if (this.frameWatchdogTimer) clearInterval(this.frameWatchdogTimer);
    this.frameWatchdogTimer = setInterval(() => {
      if (this.isStale() || !this.engine || this.engine.isDisposed) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const stallMs = performance.now() - (this.engine.lastCompletedFrameAt || 0);
      if (stallMs > 4000 && this.watchdogRestartAttempted) {
        console.warn('[Twin Watchdog] Render loop still stalled; recreating engine from fresh snapshot.');
        this.setReconnectingBanner(true);
        const container = this.container;
        startDigitalTwin(container);
      } else if (stallMs > 2000 && !this.watchdogRestartAttempted) {
        console.warn(`[Twin Watchdog] No animation frame for ${Math.round(stallMs)}ms; restarting render loop.`);
        this.watchdogRestartAttempted = true;
        this.setReconnectingBanner(true);
        this.engine.restartLoop();
      } else if (stallMs <= 1000) {
        this.watchdogRestartAttempted = false;
        this.setReconnectingBanner(false);
      }
    }, 1000);
  }

  onFrameUpdate(dt, now, realTimeSec) {
    if (this.isStale()) return;
    this.timeSec += dt;
    const waveTime = (realTimeSec !== undefined) ? realTimeSec : this.timeSec;

    this.runSubsystem('water', () => { if (this.water) this.water.update(waveTime); });
    this.runSubsystem('fleet', () => { if (this.fleet) this.fleet.update(dt, waveTime); });
    this.runSubsystem('cranes', () => { if (this.cranes) this.cranes.update(dt, this.timeSec, this.vehicles); });
    this.runSubsystem('vehicles', () => { if (this.vehicles) this.vehicles.update(dt, this.timeSec); });
    this.runSubsystem('scenarioReplay', () => { if (this.scenario && this.scenario.replay && this.scenario.replay.active) this.scenario.replay.update(dt); });
    this.runSubsystem('ui', () => { if (this.ui) this.ui.updateMonsoon(dt); });

    // Spread deferred setup/reconciliation tasks within a 6 ms per-frame budget
    if (this.frameTaskQueue.length > 0) {
      const budgetStart = performance.now();
      while (this.frameTaskQueue.length > 0 && (performance.now() - budgetStart) < 6.0) {
        const task = this.frameTaskQueue.shift();
        this.runSubsystem('orchestrator', task);
      }
    }
  }

  playOpeningFlyIn() {
    // Respects prefers-reduced-motion
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    if (!this.engine || !this.engine.camera || !this.engine.controls) return;

    // Smooth intro transition from high altitude to operational angle
    const cam = this.engine.camera;
    cam.position.set(160, 160, 220);
    const targetPos = new window.THREE.Vector3(120, 85, 130);

    let progress = 0;
    const flyIn = () => {
      if (this.isDisposed || progress >= 1) return;
      progress += 0.02;
      cam.position.lerp(targetPos, 0.05);
      requestAnimationFrame(flyIn);
    };
    flyIn();
  }

  handleLiveEvent(event, snapshot) {
    if (this.isStale() || !this.isReady) return;
    if (this.orchestrator) {
      this.orchestrator.handleEvent(event, snapshot);
    }
  }

  reconcileSnapshot(snapshot) {
    if (this.isStale()) return;
    if (this.orchestrator) {
      return this.orchestrator.reconcileSnapshot(snapshot);
    }
  }

  renderFallbackCard(reason) {
    this.container.innerHTML = `
      <div class="panel-dark" style="margin:40px auto;max-width:540px;text-align:center;padding:32px;border:1px solid #ff4d4f">
        <h3 style="color:#ff4d4f;margin-bottom:8px">3D Digital Twin Unavailable</h3>
        <p style="color:#8a99a8;font-size:13px;margin-bottom:16px">${reason || 'WebGL context could not be acquired.'}</p>
        <div style="background:#081826;border:1px solid #1f364d;border-radius:6px;padding:12px;margin-bottom:18px;text-align:left;font-size:12px">
          <div style="font-weight:700;color:#2bd4e8;margin-bottom:6px">2D Fallback Telemetry:</div>
          <div>• 4 Active Berths (B1-B4) monitored via SSE</div>
          <div>• Ship-to-Shore Cranes QC-01 to QC-06 operational</div>
          <div>• View live tabular statuses on <a href="#ships" style="color:#2bd4e8">Arrivals & Berths</a></div>
        </div>
        <button class="btn btn-primary" onclick="window.location.reload()">Retry 3D Twin</button>
      </div>
    `;
  }

  handleContextLost() {
    this.renderFallbackCard('WebGL context was lost by your GPU or browser.');
  }

  handleContextRestored() {
    console.log('Context restored, restarting 3D twin...');
    this.init();
  }

  dispose() {
    this.isDisposed = true;
    this.isReady = false;
    this.frameTaskQueue = [];
    if (this.frameWatchdogTimer) {
      clearInterval(this.frameWatchdogTimer);
      this.frameWatchdogTimer = null;
    }
    if (this.partialModeBanner && this.partialModeBanner.parentNode) {
      this.partialModeBanner.parentNode.removeChild(this.partialModeBanner);
    }
    if (this.reconnectingBanner && this.reconnectingBanner.parentNode) {
      this.reconnectingBanner.parentNode.removeChild(this.reconnectingBanner);
    }
    if (this.orchestrator) this.orchestrator.dispose();
    if (this.picking) this.picking.dispose();
    if (this.inspector) this.inspector.dispose();
    if (this.scenario) this.scenario.dispose();
    if (this.ui) this.ui.dispose();
    if (this.yard) this.yard.dispose();
    if (this.water) this.water.dispose();
    if (this.containers) this.containers.dispose();
    if (this.fleet) this.fleet.dispose();
    if (this.cranes) this.cranes.dispose();
    if (this.vehicles) this.vehicles.dispose();
    if (this.assets) this.assets.dispose();
    if (modelLibrary) modelLibrary.dispose();
    if (this.engine) this.engine.dispose();

    if (currentTwinInstance === this) currentTwinInstance = null;
    if (typeof window !== 'undefined' && window.PORT_TWIN === this) window.PORT_TWIN = null;
  }
}

export function startDigitalTwin(containerEl) {
  const token = ++currentMountToken;
  if (currentTwinInstance) {
    currentTwinInstance.dispose();
    currentTwinInstance = null;
  }
  if (typeof window !== 'undefined' && window.PORT_TWIN) {
    window.PORT_TWIN.dispose();
    window.PORT_TWIN = null;
  }
  const twin = new PortSyncDigitalTwin(containerEl, token);
  currentTwinInstance = twin;
  if (typeof window !== 'undefined') window.PORT_TWIN = twin;
  return twin;
}

export function stopDigitalTwin() {
  if (window.PORT_TWIN) {
    window.PORT_TWIN.dispose();
    window.PORT_TWIN = null;
  }
}
