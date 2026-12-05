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

export class PortSyncDigitalTwin {
  constructor(containerEl) {
    this.container = containerEl;
    this.isDisposed = false;
    this.timeSec = 0;

    this.init();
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

      // 8. Initial Data Fetch & Snap
      await this.loadInitialState();

      // Cinematic fly-in (if motion preferred)
      this.playOpeningFlyIn();

      window.PORT_TWIN = this;
    } catch (err) {
      console.error('PortSync 3D Digital Twin initialization failed:', err);
      this.renderFallbackCard(err.message);
    }
  }

  async loadInitialState() {
    try {
      const res = await fetch('/api/twin');
      if (res.ok) {
        const snap = await res.json();
        if (typeof window !== 'undefined') window.TWIN_LAST_SYNC_MS = Date.now();
        this.orchestrator.reconcileSnapshot(snap);
      }
    } catch (e) {
      console.warn('Initial twin snapshot fetch failed:', e);
    }
  }

  onFrameUpdate(dt, now, realTimeSec) {
    this.timeSec += dt;
    const waveTime = (realTimeSec !== undefined) ? realTimeSec : this.timeSec;

    if (this.water) this.water.update(waveTime);
    if (this.fleet) this.fleet.update(dt, waveTime);
    if (this.cranes) this.cranes.update(dt, this.timeSec, this.vehicles);
    if (this.vehicles) this.vehicles.update(dt, this.timeSec);
    if (this.ui) this.ui.updateMonsoon(dt);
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
    if (this.orchestrator) {
      this.orchestrator.handleEvent(event, snapshot);
    }
  }

  reconcileSnapshot(snapshot) {
    if (this.orchestrator) {
      this.orchestrator.reconcileSnapshot(snapshot);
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

    window.PORT_TWIN = null;
  }
}

export function startDigitalTwin(containerEl) {
  if (window.PORT_TWIN) {
    window.PORT_TWIN.dispose();
  }
  return new PortSyncDigitalTwin(containerEl);
}

export function stopDigitalTwin() {
  if (window.PORT_TWIN) {
    window.PORT_TWIN.dispose();
    window.PORT_TWIN = null;
  }
}
