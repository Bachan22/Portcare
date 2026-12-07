/**
 * scenarioReplay.js - 3D Scenario Replay Controller, Pooled Overlays, & "How PortSync Handled It" Panel
 * Driven strictly by scenarioEngine.js timeline + explanation objects.
 * Zero mutations to live state, API, SSE, localStorage, or DB.
 * Disposes all geometries, materials, textures, sprites, and DOM elements on Exit / tab leave.
 */

import { layout } from './layout.js';
import { ScenarioSandbox } from './scenarioSandbox.js';
import { getAnchorageSlotPos } from './scenarioEngine.js';

const SIM_DURATION_SEC = 3600;
const QUALITY_SHIP_CAPS = { high: 12, medium: 8, low: 5 };
const EVENT_COLORS = {
  CRANE_FAULT: '#ff4d4f',
  BERTH_CLOSED: '#ff4d4f',
  TRUCK_SHORTAGE: '#ff4d4f',
  DRIVER_SHORTAGE: '#ff4d4f',
  SLA_MISSED: '#ff4d4f',
  WAREHOUSE_FULL: '#f59e0b',
  FUEL_LOW: '#f59e0b',
  WEATHER_START: '#38bdf8',
  CRANE_REASSIGN: '#00e5a3',
  CRANE_RESTORE: '#00e5a3',
  BERTH_REOPEN: '#00e5a3',
  TRUCK_REFUEL: '#00e5a3',
  WAREHOUSE_OVERFLOW_TO_RAIL: '#00e5a3',
  SLA_MET: '#00e5a3',
  SHIP_ASSIGN_BERTH: '#2bd4e8',
  SHIP_BERTH: '#2bd4e8',
  SHIP_DEPART: '#94a3b8'
};

function formatSimTime(tSec) {
  const s = Math.max(0, Math.round(tSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function escHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ScenarioReplay3D {
  constructor(twinApp, scenarioCtrl) {
    this.app = twinApp;
    this.scenario = scenarioCtrl;
    this.THREE = typeof window !== 'undefined' ? window.THREE : null;
    this.sandbox = new ScenarioSandbox();

    this.active = false;
    this.isPlaying = false;
    this.speed = 1;
    this.simTime = 0; // 0..3600 simulated seconds
    this.policy = 'portSync';
    this.followEvents = false;
    this.scenarioName = 'Scenario';
    this.result = null;
    this.timeline = [];
    this.lastAppliedIdx = -1;
    this.savedLiveSnapshot = null;
    this.wasMonsoonBefore = false;
    this._lastUserInputAt = 0;
    this._variantMaterialCache = new Map(); // `${baseMat.uuid}:${state}` -> cloned Material
    this._swappedCraneMeshes = new Map();   // `${mesh.uuid}:${idx}` -> { mesh, idx, isArray, origMat }
    this.bannerCollapsed = false;

    this.scenarioGroup = null;
    this.pulseRings = [];
    this.smokeSystems = [];
    this.tempObjects = [];
    this.labelSprites = new Map();
    this.cameraLerpActive = false;
    this.cameraTargetGoal = null;
    this.cameraPosGoal = null;

    // Pre-allocated scratch vectors for zero per-frame allocations
    this._scratchVec = this.THREE ? new this.THREE.Vector3() : null;
    this._userCancelFollow = () => {
      this._lastUserInputAt = Date.now();
      if (this.followEvents) {
        this.followEvents = false;
        this.cameraLerpActive = false;
        const cb = this.bannerEl?.querySelector('#sc-follow-toggle');
        if (cb) cb.checked = false;
      }
    };

    this.bannerEl = null;
    this.tickerEl = null;
    this.panelEl = null;
    this.lastRenderedStateHash = '';
  }

  getQualityShipCap() {
    const tier = String(this.app?.engine?.qualityTier || 'high').toLowerCase();
    return QUALITY_SHIP_CAPS[tier] || 12;
  }

  enter(result, scenarioName, savedLiveSnapshot) {
    this.exit(false); // clean any prior state without re-fetching
    this.result = result;
    this.scenarioName = scenarioName || 'Custom Scenario';
    this.savedLiveSnapshot = savedLiveSnapshot ? JSON.parse(JSON.stringify(savedLiveSnapshot)) : null;
    this.wasMonsoonBefore = Boolean(this.app?.ui?.isMonsoon);

    this.active = true;
    this.isPlaying = true;
    this.speed = 1;
    this.simTime = 0;
    this.policy = this.scenario?.activePolicy === 'manual' ? 'manual' : 'portSync';
    this.timeline = (this.result?.policyTimelines?.[this.policy] || this.result?.timeline || []);
    this.lastAppliedIdx = -1;
    this.followEvents = false;
    this._lastUserInputAt = 0;

    if (this.THREE && this.app?.engine?.scene) {
      this.sandbox.enter(this.app);
      this.scenarioGroup = new this.THREE.Group();
      this.scenarioGroup.name = 'scenario_replay_overlays';
      if (this.sandbox.sandboxRoot) {
        this.sandbox.sandboxRoot.add(this.scenarioGroup);
      } else {
        this.app.engine.scene.add(this.scenarioGroup);
      }
      this.frameOverviewCamera();
    } else {
      this.sandbox.enter(this.app);
    }

    const canvasEl = this.app?.engine?.renderer?.domElement;
    if (canvasEl) {
      canvasEl.addEventListener('pointerdown', this._userCancelFollow);
      canvasEl.addEventListener('wheel', this._userCancelFollow, { passive: true });
    }

    this.mountUI();
    this.seekTo(0);
  }

  setPolicy(policy) {
    if (!this.active || !this.result) return;
    this.policy = policy === 'manual' ? 'manual' : 'portSync';
    if (this.scenario) this.scenario.activePolicy = this.policy;
    this.timeline = this.result.policyTimelines?.[this.policy] || this.result.timeline || [];
    this.renderTimelineMarkers();
    this.seekTo(this.simTime);
    this.updatePolicyButtons();
  }

  setSpeed(spd) {
    this.speed = Math.max(1, Math.min(4, Number(spd) || 1));
    this.updateSpeedButtons();
  }

  togglePlay() {
    this.isPlaying = !this.isPlaying;
    const btn = this.bannerEl?.querySelector('#sc-play-btn');
    if (btn) btn.textContent = this.isPlaying ? 'Pause' : 'Play';
  }

  stop() {
    this.isPlaying = false;
    this.seekTo(0);
    const btn = this.bannerEl?.querySelector('#sc-play-btn');
    if (btn) btn.textContent = 'Play';
  }

  restart() {
    this.simTime = 0;
    this.isPlaying = true;
    this.seekTo(0);
    const btn = this.bannerEl?.querySelector('#sc-play-btn');
    if (btn) btn.textContent = 'Pause';
  }

  seekTo(targetSec) {
    if (!this.active) return;
    this.simTime = Math.max(0, Math.min(SIM_DURATION_SEC, Number(targetSec) || 0));
    const state = this.buildStateAtTime(this.simTime);
    this.applyScenarioStateTo3D(state);
    this.updateUIForTime(state);
  }

  update(dt) {
    if (!this.active) return;

    // 1. Advance replay clock strictly from requestAnimationFrame dt * speed
    if (this.isPlaying) {
      // Scale 1x so 60 simulated minutes replay smoothly in ~60s real time at 1x (60 sim-s / real-s)
      const simDelta = dt * 60 * this.speed;
      this.simTime = Math.min(SIM_DURATION_SEC, this.simTime + simDelta);

      const state = this.buildStateAtTime(this.simTime);
      const stateHash = `${state.lastEventIdx}|${state.monsoon}|${state.faultedCranes.size}|${state.closedBerths.size}|${state.waitingShips.length}|${state.dockedShips.length}`;
      if (stateHash !== this.lastRenderedStateHash) {
        this.lastRenderedStateHash = stateHash;
        this.applyScenarioStateTo3D(state);
      }
      this.updateUIForTime(state);

      if (this.simTime >= SIM_DURATION_SEC) {
        this.isPlaying = false;
        const btn = this.bannerEl?.querySelector('#sc-play-btn');
        if (btn) btn.textContent = 'Play';
      }
    }

    // 2. Zero-allocation pulse/smoke animation on active overlays
    const nowSec = this.app?.timeSec || 0;
    for (let i = 0; i < this.pulseRings.length; i++) {
      const ring = this.pulseRings[i];
      const s = 1 + 0.28 * Math.sin(nowSec * 5 + i);
      ring.scale.set(s, s, 1);
    }
    for (let i = 0; i < this.smokeSystems.length; i++) {
      const pts = this.smokeSystems[i];
      const attr = pts.geometry?.attributes?.position;
      if (attr) {
        const arr = attr.array;
        for (let j = 1; j < arr.length; j += 3) {
          arr[j] += dt * 4.5;
          if (arr[j] > 18) arr[j] = 1.5;
        }
        attr.needsUpdate = true;
      }
    }

    // 3. Optional gentle camera nudge if "Follow events" is ON
    if (this.followEvents && this.cameraLerpActive && this.cameraTargetGoal && this.app?.engine?.controls) {
      const controls = this.app.engine.controls;
      controls.target.lerp(this.cameraTargetGoal, Math.min(1, dt * 3.5));
      if (this.cameraPosGoal && this.app.engine.camera) {
        this.app.engine.camera.position.lerp(this.cameraPosGoal, Math.min(1, dt * 2.5));
      }
      if (controls.target.distanceTo(this.cameraTargetGoal) < 0.8) {
        this.cameraLerpActive = false;
      }
    }
  }

  buildStateAtTime(tSec) {
    const base = this.savedLiveSnapshot || {};
    const berthsMap = new Map();
    (base.berths && base.berths.length ? base.berths : [
      { id: 'B1', status: 'Occupied', ship_id: 'MV Kaveri' },
      { id: 'B2', status: 'Occupied', ship_id: 'MV Narmada' },
      { id: 'B3', status: 'Vacant', ship_id: null },
      { id: 'B4', status: 'Vacant', ship_id: null }
    ]).forEach(b => berthsMap.set(b.id, { id: b.id, status: b.status === 'Maintenance' ? 'Vacant' : b.status, ship: b.ship_id || b.ship || null }));

    const shipsMap = new Map();
    (base.ships && base.ships.length ? base.ships : [
      { id: 'MV Kaveri', name: 'MV Kaveri', status: 'Docked', berth_id: 'B1', priority: 'High' },
      { id: 'MV Narmada', name: 'MV Narmada', status: 'Docked', berth_id: 'B2', priority: 'Medium' }
    ]).forEach(s => {
      if (s.status === 'Docked') {
        const id = s.name || s.id;
        shipsMap.set(id, { id, name: id, status: s.status, berth_id: s.berth_id || null, priority: s.priority || 'Medium' });
      }
    });

    const faultedCranes = new Map();
    const reassignedCranes = new Map();
    const restoredCranes = new Map();
    const closedBerths = new Set();
    const lowFuelTrucks = new Set();
    const fullWarehouses = new Map();
    const railOverflows = [];
    const routes = [];
    let truckShortage = null;
    let driverShortage = null;
    let craneProductivity = 1.0;
    let monsoon = false;
    let lastDecision = null;
    let lastEvent = null;
    let lastEventIdx = -1;
    let latestKpiSample = null;
    let trucksQueued = 0;

    for (let i = 0; i < this.timeline.length; i++) {
      const ev = this.timeline[i];
      if (ev.t > tSec) break;
      lastEventIdx = i;
      lastEvent = ev;

      switch (ev.type) {
        case 'WEATHER_START':
          monsoon = true;
          break;
        case 'WEATHER_END':
          monsoon = false;
          break;
        case 'CRANE_PRODUCTIVITY':
          craneProductivity = Number(ev.data?.factor ?? 1.0) || 1.0;
          break;
        case 'CRANE_FAULT':
          faultedCranes.set(ev.entityId, ev);
          lastDecision = ev;
          break;
        case 'CRANE_REASSIGN':
          reassignedCranes.set(ev.data?.toCrane || ev.entityId, ev);
          lastDecision = ev;
          break;
        case 'CRANE_RESTORE':
          faultedCranes.delete(ev.entityId);
          restoredCranes.set(ev.entityId, ev.t);
          for (const [k, rv] of reassignedCranes.entries()) {
            if (rv.data?.fromCrane === ev.entityId) reassignedCranes.delete(k);
          }
          break;
        case 'BERTH_CLOSED': {
          const bid = ev.data?.berthId || ev.entityId;
          closedBerths.add(bid);
          const b = berthsMap.get(bid);
          if (b) { b.status = 'Maintenance'; b.ship = null; }
          lastDecision = ev;
          break;
        }
        case 'BERTH_REOPEN': {
          const bid = ev.data?.berthId || ev.entityId;
          closedBerths.delete(bid);
          const b = berthsMap.get(bid);
          if (b && !b.ship) b.status = 'Vacant';
          break;
        }
        case 'SHIP_ARRIVE_ANCHORAGE':
        case 'SHIP_QUEUE': {
          const sid = ev.data?.shipId || ev.entityId;
          const existing = shipsMap.get(sid) || { id: sid, name: sid, priority: ev.data?.priority || 'Medium', status: 'Approaching', berth_id: null };
          if (existing.status !== 'Docked' && existing.status !== 'Departed') {
            existing.status = 'Approaching';
            existing.berth_id = null;
          }
          if (ev.data?.priority) existing.priority = ev.data.priority;
          shipsMap.set(sid, existing);
          break;
        }
        case 'SHIP_ASSIGN_BERTH':
        case 'SHIP_BERTH': {
          const sid = ev.data?.shipId || ev.entityId;
          const bid = ev.data?.berthId;
          const existing = shipsMap.get(sid) || { id: sid, name: sid, priority: 'Medium' };
          existing.status = 'Docked';
          existing.berth_id = bid;
          shipsMap.set(sid, existing);
          if (bid && berthsMap.has(bid)) {
            berthsMap.get(bid).status = 'Occupied';
            berthsMap.get(bid).ship = sid;
          }
          if (ev.type === 'SHIP_ASSIGN_BERTH') {
            lastDecision = ev;
            routes.push({ shipId: sid, berthId: bid, type: 'assign' });
          }
          break;
        }
        case 'SHIP_REROUTE':
          routes.push({ shipId: ev.data?.shipId || ev.entityId, berthId: null, type: 'reroute' });
          lastDecision = ev;
          break;
        case 'SHIP_DEPART': {
          const sid = ev.data?.shipId || ev.entityId;
          const existing = shipsMap.get(sid);
          if (existing) {
            if (existing.berth_id && berthsMap.has(existing.berth_id)) {
              const b = berthsMap.get(existing.berth_id);
              if (!closedBerths.has(b.id)) b.status = 'Vacant';
              b.ship = null;
            }
            existing.status = 'Departed';
            existing.berth_id = null;
          }
          break;
        }
        case 'TRUCK_SHORTAGE':
          truckShortage = ev.data;
          break;
        case 'DRIVER_SHORTAGE':
          driverShortage = ev.data;
          break;
        case 'TRUCK_QUEUE':
          trucksQueued += 1;
          break;
        case 'FUEL_LOW':
          lowFuelTrucks.add(ev.data?.truckId || ev.entityId);
          break;
        case 'TRUCK_REFUEL':
          lowFuelTrucks.delete(ev.data?.truckId || ev.entityId);
          break;
        case 'WAREHOUSE_FULL':
          fullWarehouses.set(ev.data?.id || ev.entityId, ev.data);
          break;
        case 'WAREHOUSE_OVERFLOW_TO_RAIL':
          railOverflows.push(ev.data);
          lastDecision = ev;
          break;
        case 'KPI_SAMPLE':
          latestKpiSample = ev.data?.kpis || ev.data;
          break;
      }
    }

    const allShips = [...shipsMap.values()];
    const dockedShips = allShips.filter(s => s.status === 'Docked');
    const waitingShips = allShips.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval');

    return {
      tSec,
      lastEventIdx,
      lastEvent,
      lastDecision,
      berths: [...berthsMap.values()],
      dockedShips,
      waitingShips,
      faultedCranes,
      reassignedCranes,
      restoredCranes,
      closedBerths,
      lowFuelTrucks,
      fullWarehouses,
      railOverflows,
      routes: routes.slice(-3),
      truckShortage,
      driverShortage,
      trucksQueued,
      craneProductivity,
      monsoon,
      latestKpiSample
    };
  }

  clearScenarioOverlays() {
    if (!this.scenarioGroup) return;
    for (const obj of this.tempObjects) {
      this.scenarioGroup.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
        } else {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      }
    }
    this.tempObjects = [];
    this.pulseRings = [];
    this.smokeSystems = [];
    this.labelSprites.clear();
  }

  makeLabelSprite(text, bgColor = 'rgba(8, 24, 38, 0.92)', borderColor = '#2bd4e8', textColor = '#ffffff') {
    if (!this.THREE || typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 68;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, 352, 60, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = 'bold 24px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(0, 26), 180, 34);

    const tex = new this.THREE.CanvasTexture(canvas);
    const mat = new this.THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      sizeAttenuation: false
    });
    const sprite = new this.THREE.Sprite(mat);
    sprite.renderOrder = 998;
    sprite.scale.set(0.16, 0.031, 1);
    return sprite;
  }

  makeXSignSprite() {
    if (!this.THREE || typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fecaca';
    ctx.stroke();

    ctx.strokeStyle = '#ff4d4f';
    ctx.lineCap = 'round';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(36, 36);
    ctx.lineTo(92, 92);
    ctx.moveTo(92, 36);
    ctx.lineTo(36, 92);
    ctx.stroke();

    const tex = new this.THREE.CanvasTexture(canvas);
    const mat = new this.THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      sizeAttenuation: false
    });
    const sprite = new this.THREE.Sprite(mat);
    sprite.renderOrder = 999;
    sprite.scale.set(0.068, 0.068, 1);
    return sprite;
  }

  getOrCreateVariantMaterial(baseMat, state) {
    if (!baseMat) return baseMat;
    const key = `${baseMat.uuid}:${state}`;
    if (this._variantMaterialCache.has(key)) {
      return this._variantMaterialCache.get(key);
    }
    const variant = baseMat.clone();
    if (state === 'fault') {
      if (variant.color) {
        const hsl = { h: 0, s: 0, l: 0 };
        variant.color.getHSL(hsl);
        variant.color.setHSL(0.0, Math.min(0.25, hsl.s * 0.35), Math.max(0.15, hsl.l * 0.55));
      }
      if (variant.emissive) variant.emissive.setHex(0x4a0808);
    } else if (state === 'cover') {
      if (variant.emissive) variant.emissive.setHex(0x7c4a03);
    }
    this._variantMaterialCache.set(key, variant);
    return variant;
  }

  restoreAllCraneTints() {
    for (const [, rec] of this._swappedCraneMeshes.entries()) {
      const { mesh, idx, isArray, origMat } = rec;
      if (!mesh) continue;
      if (isArray && Array.isArray(mesh.material)) {
        mesh.material[idx] = origMat;
      } else if (!isArray) {
        mesh.material = origMat;
      }
    }
    this._swappedCraneMeshes.clear();
  }

  disposeVariantMaterials() {
    this.restoreAllCraneTints();
    for (const [, mat] of this._variantMaterialCache.entries()) {
      if (mat && typeof mat.dispose === 'function') mat.dispose();
    }
    this._variantMaterialCache.clear();
  }

  applyCraneTint(craneId, mode) {
    const cObj = this.app?.cranes?.cranes?.get(craneId);
    if (!cObj || !cObj.group) return;
    cObj.group.traverse(child => {
      if (!child.isMesh || !child.material) return;
      const isArray = Array.isArray(child.material);
      const mats = isArray ? child.material : [child.material];
      mats.forEach((mat, idx) => {
        const key = `${child.uuid}:${idx}`;
        let origMat = mat;
        if (this._swappedCraneMeshes.has(key)) {
          origMat = this._swappedCraneMeshes.get(key).origMat;
        } else {
          this._swappedCraneMeshes.set(key, { mesh: child, idx, isArray, origMat: mat });
        }
        const variant = this.getOrCreateVariantMaterial(origMat, mode);
        if (isArray) child.material[idx] = variant;
        else child.material = variant;
      });
    });
  }

  frameOverviewCamera() {
    if (!this.THREE || !this.app?.engine?.camera || !this.app?.engine?.controls) return;
    const cam = this.app.engine.camera;
    const ctrl = this.app.engine.controls;
    cam.near = 0.5;
    cam.far = 4000;
    cam.updateProjectionMatrix();
    ctrl.target.set(160, 2, 45);
    cam.position.set(160, 115, 220);
    ctrl.update();
  }

  applyScenarioStateTo3D(state) {
    // 1. Sync Monsoon mode
    if (this.app?.ui && typeof this.app.ui.setMonsoonState === 'function') {
      this.app.ui.setMonsoonState(state.monsoon);
    }

    // 2. Drive ShipFleet with quality-tier cap on extra anchorage vessels + fixed non-overlapping anchorage grid
    const cap = this.getQualityShipCap();
    const cappedWaiting = state.waitingShips.slice(0, cap).map((s, idx) => ({
      ...s,
      anchorageSlot: idx,
      anchoragePos: getAnchorageSlotPos(idx)
    }));
    const overflowWaitingCount = Math.max(0, state.waitingShips.length - cap);
    const visibleShips = [...state.dockedShips, ...cappedWaiting];

    if (this.app?.fleet) {
      this.app.fleet.updateFleet(visibleShips, state.berths, null);
    }

    // 3. Drive CraneFleet status & productivity
    if (this.app?.cranes) {
      const baseCranes = (this.savedLiveSnapshot?.cranes || [
        { id: 'QC-01', berth_id: 'B1', status: 'Active' },
        { id: 'QC-02', berth_id: 'B2', status: 'Active' },
        { id: 'QC-03', berth_id: 'B3', status: 'Idle' },
        { id: 'QC-04', berth_id: 'B4', status: 'Idle' },
        { id: 'QC-05', berth_id: 'B3', status: 'Idle' },
        { id: 'QC-06', berth_id: 'B4', status: 'Idle' }
      ]).map(c => {
        const isFault = state.faultedCranes.has(c.id);
        const isReassigned = state.reassignedCranes.has(c.id);
        return {
          ...c,
          status: isFault ? 'Maintenance' : (isReassigned || state.dockedShips.length ? 'Active' : c.status)
        };
      });
      this.app.cranes.updateCranes(baseCranes, state.berths, visibleShips);
      this.app.cranes.scenarioSpeedFactor = state.craneProductivity;
    }

    // 4. Drive VehicleFleet active count
    if (this.app?.vehicles) {
      const baseTrucks = this.savedLiveSnapshot?.vehicles || this.savedLiveSnapshot?.trucks || [];
      const trucksDesired = Math.min(this.result?.baselineKPIs ? (this.scenario?.params?.trucksAvailable ?? 8) : 8, Math.max(2, baseTrucks.length || 8));
      const activeList = baseTrucks.slice(0, trucksDesired).map((v, idx) => ({
        ...v,
        status: idx >= (this.scenario?.params?.driversOnShift ?? 8) ? 'Maintenance' : (state.lowFuelTrucks.has(v.id) ? 'Idle' : 'Moving')
      }));
      if (typeof this.app.vehicles.updateVehicles === 'function') {
        this.app.vehicles.updateVehicles(activeList);
      }
    }

    // 4b. Update twin header chips with SCENARIO tag + amber outline
    const openBerths = state.berths.filter(b => !b.closed);
    const usedBerths = openBerths.filter(b => b.status === 'Occupied' || b.ship).length;
    const totalCranes = (this.savedLiveSnapshot?.cranes?.length || 6);
    const activeCranes = Math.max(0, totalCranes - state.faultedCranes.size);
    const activeTrucks = this.scenario?.params?.trucksAvailable ?? 8;
    this.sandbox.updateSandboxHeaderChips({
      docked: state.dockedShips.length,
      waiting: state.waitingShips.length,
      berthsUsed: usedBerths,
      berthsTotal: state.berths.length || 4,
      cranesActive: activeCranes,
      cranesTotal: totalCranes,
      trucksIdle: Math.max(0, activeTrucks - state.dockedShips.length * 2),
      containers: state.dockedShips.length * 10 + state.trucksQueued
    });

    // 5. Rebuild scenario 3D overlays cleanly
    this.disposeVariantMaterials();
    this.clearScenarioOverlays();
    if (!this.THREE || !this.scenarioGroup) return;
    const THREE = this.THREE;

    // 5a. Faulted cranes: frozen + red tint + big red "X" + "QC-0X OUT OF SERVICE" + pulsing beacon
    for (const [craneId] of state.faultedCranes.entries()) {
      this.applyCraneTint(craneId, 'fault');
      const craneObj = this.app?.cranes?.cranes?.get(craneId);
      const pos = craneObj?.group?.position || new THREE.Vector3(layout.berthCenterX('B1'), 3.2, 2);

      const ringGeom = new THREE.RingGeometry(4.5, 6.4, 28);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4d4f, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false });
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.renderOrder = 995;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 3.35, pos.z);
      this.scenarioGroup.add(ring);
      this.tempObjects.push(ring);
      this.pulseRings.push(ring);

      const smokeGeom = new THREE.BufferGeometry();
      const sPos = new Float32Array(24 * 3);
      for (let i = 0; i < 24; i++) {
        sPos[i * 3] = pos.x + (Math.random() - 0.5) * 2.5;
        sPos[i * 3 + 1] = 2 + Math.random() * 14;
        sPos[i * 3 + 2] = pos.z + (Math.random() - 0.5) * 2.5;
      }
      smokeGeom.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      const smokeMat = new THREE.PointsMaterial({ color: 0xff7875, size: 1.4, transparent: true, opacity: 0.7 });
      const smoke = new THREE.Points(smokeGeom, smokeMat);
      this.scenarioGroup.add(smoke);
      this.tempObjects.push(smoke);
      this.smokeSystems.push(smoke);

      const xSign = this.makeXSignSprite();
      if (xSign) {
        xSign.position.set(pos.x, 34, pos.z);
        this.scenarioGroup.add(xSign);
        this.tempObjects.push(xSign);
      }

      const lbl = this.makeLabelSprite(`${craneId} OUT OF SERVICE`, 'rgba(127,29,29,0.95)', '#ff4d4f', '#fecaca');
      if (lbl) {
        lbl.position.set(pos.x, 25, pos.z);
        this.scenarioGroup.add(lbl);
        this.tempObjects.push(lbl);
      }
    }

    // 5a-2. Restored cranes: green "QC-0X BACK ONLINE" badge for 300 sim-sec
    for (const [craneId, rTime] of state.restoredCranes.entries()) {
      if (state.faultedCranes.has(craneId)) continue;
      if (state.tSec - rTime <= 300) {
        const craneObj = this.app?.cranes?.cranes?.get(craneId);
        const pos = craneObj?.group?.position || new THREE.Vector3(layout.berthCenterX('B1'), 3.2, 2);
        const okLbl = this.makeLabelSprite(`${craneId} BACK ONLINE`, 'rgba(6,78,59,0.95)', '#00e5a3', '#a7f3d0');
        if (okLbl) {
          okLbl.position.set(pos.x, 25, pos.z);
          this.scenarioGroup.add(okLbl);
          this.tempObjects.push(okLbl);
        }
      }
    }

    // 5b. Reassigned cranes: amber tint + dashed arrow from faulty crane + "covering QC-0X"
    for (const [toCraneId, ev] of state.reassignedCranes.entries()) {
      this.applyCraneTint(toCraneId, 'cover');
      const fromCraneId = ev.data?.fromCrane;
      const toObj = this.app?.cranes?.cranes?.get(toCraneId);
      const fromObj = this.app?.cranes?.cranes?.get(fromCraneId);
      const toPos = toObj?.group?.position || new THREE.Vector3(layout.berthCenterX('B3'), 3.2, 2);
      const fromPos = fromObj?.group?.position || new THREE.Vector3(layout.berthCenterX('B1'), 3.2, 2);

      const ringGeom = new THREE.RingGeometry(4.5, 6.0, 28);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false });
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.renderOrder = 995;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(toPos.x, 3.35, toPos.z);
      this.scenarioGroup.add(ring);
      this.tempObjects.push(ring);

      const lineGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(fromPos.x, 14, fromPos.z),
        new THREE.Vector3((fromPos.x + toPos.x) / 2, 22, (fromPos.z + toPos.z) / 2),
        new THREE.Vector3(toPos.x, 14, toPos.z)
      ]);
      const lineMat = new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 3, gapSize: 2, depthTest: false });
      const line = new THREE.Line(lineGeom, lineMat);
      line.renderOrder = 996;
      line.computeLineDistances();
      this.scenarioGroup.add(line);
      this.tempObjects.push(line);

      const lbl = this.makeLabelSprite(`covering ${fromCraneId}`, 'rgba(120,53,15,0.95)', '#f59e0b', '#fef3c7');
      if (lbl) {
        lbl.position.set(toPos.x, 27, toPos.z);
        this.scenarioGroup.add(lbl);
        this.tempObjects.push(lbl);
      }
    }

    // 5c. Slow cranes yellow tint ring when productivity < 0.8
    if (state.craneProductivity < 0.8 && this.app?.cranes?.cranes) {
      for (const [cid, cObj] of this.app.cranes.cranes.entries()) {
        if (state.faultedCranes.has(cid)) continue;
        const p = cObj?.group?.position;
        if (!p) continue;
        const yRing = new THREE.Mesh(
          new THREE.RingGeometry(3.8, 4.6, 20),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
        );
        yRing.rotation.x = -Math.PI / 2;
        yRing.position.set(p.x, 3.32, p.z);
        this.scenarioGroup.add(yRing);
        this.tempObjects.push(yRing);
      }
    }

    // 5d. Closed berths: striped barrier + "CLOSED" sign
    for (const berthId of state.closedBerths) {
      const bx = layout.berthCenterX(berthId);
      const barGeom = new THREE.BoxGeometry(58, 2.2, 2.0);
      const barMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const bar = new THREE.Mesh(barGeom, barMat);
      bar.position.set(bx, 4.2, -4.0);
      this.scenarioGroup.add(bar);
      this.tempObjects.push(bar);

      const lbl = this.makeLabelSprite(`${berthId}: CLOSED`, 'rgba(127,29,29,0.95)', '#ef4444', '#ffffff');
      if (lbl) {
        lbl.position.set(bx, 11, -4.0);
        this.scenarioGroup.add(lbl);
        this.tempObjects.push(lbl);
      }
    }

    // 5e. Waiting ships numbered queue tags (Q1, Q2...) + Priority gold marker + "+N more"
    cappedWaiting.forEach((s, idx) => {
      const slotPos = s.anchoragePos || getAnchorageSlotPos(idx);
      const shipObj = this.app?.fleet?.ships?.get(s.id);
      const pos = shipObj?.group?.position || new THREE.Vector3(slotPos.x, 0, slotPos.z);
      const isHigh = String(s.priority || '').toLowerCase() === 'high';
      const tag = isHigh ? `Q${idx + 1} ★ HIGH` : `Q${idx + 1}: ${s.id}`;
      const lbl = this.makeLabelSprite(
        tag,
        isHigh ? 'rgba(120,53,15,0.92)' : 'rgba(8,24,38,0.9)',
        isHigh ? '#fbbf24' : '#2bd4e8',
        isHigh ? '#fde68a' : '#ffffff'
      );
      if (lbl) {
        lbl.position.set(pos.x, 20, pos.z);
        this.scenarioGroup.add(lbl);
        this.tempObjects.push(lbl);
      }
    });
    if (overflowWaitingCount > 0) {
      const moreLbl = this.makeLabelSprite(`+${overflowWaitingCount} more in anchorage`, 'rgba(15,23,42,0.92)', '#fbbf24', '#fde68a');
      if (moreLbl) {
        moreLbl.position.set(layout.berthCenterX('B2'), 28, 195);
        this.scenarioGroup.add(moreLbl);
        this.tempObjects.push(moreLbl);
      }
    }

    // 5f. Ship berth assignment / reroute curve lines (seaward +Z arrival lane -> berth)
    for (const rt of state.routes) {
      if (!rt.berthId) continue;
      const bx = layout.berthCenterX(rt.berthId);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx + 25, 0.8, 155),
        new THREE.Vector3(bx + 8, 0.8, 118),
        new THREE.Vector3(bx, 0.8, 34)
      ]);
      const pts = curve.getPoints(24);
      const cGeom = new THREE.BufferGeometry().setFromPoints(pts);
      const cMat = new THREE.LineDashedMaterial({ color: rt.type === 'reroute' ? 0xf59e0b : 0x2bd4e8, dashSize: 4, gapSize: 2 });
      const cLine = new THREE.Line(cGeom, cMat);
      cLine.computeLineDistances();
      this.scenarioGroup.add(cLine);
      this.tempObjects.push(cLine);
    }

    // 5g. Warehouse full red indicator & rail overflow line
    if (state.fullWarehouses.size > 0) {
      let idx = 0;
      for (const [, wh] of state.fullWarehouses.entries()) {
        const wx = 45 + idx * 65;
        const lbl = this.makeLabelSprite(`${wh.name || 'Warehouse'}: ${wh.utilizationPct}% FULL`, 'rgba(127,29,29,0.95)', '#ef4444', '#fecaca');
        if (lbl) {
          lbl.position.set(wx, 18, 55);
          this.scenarioGroup.add(lbl);
          this.tempObjects.push(lbl);
        }
        idx++;
      }
    }
    if (state.railOverflows.length > 0) {
      const rGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(105, 5, 55),
        new THREE.Vector3(240, 5, 78)
      ]);
      const rLine = new THREE.Line(rGeom, new THREE.LineDashedMaterial({ color: 0x00e5a3, dashSize: 4, gapSize: 2 }));
      rLine.computeLineDistances();
      this.scenarioGroup.add(rLine);
      this.tempObjects.push(rLine);
      const rLbl = this.makeLabelSprite('Overflow -> Rail Yard', 'rgba(6,78,59,0.92)', '#00e5a3', '#a7f3d0');
      if (rLbl) {
        rLbl.position.set(185, 14, 70);
        this.scenarioGroup.add(rLbl);
        this.tempObjects.push(rLbl);
      }
    }

    // 5h. Driver shortage / Truck queue / Fuel low markers
    if (state.driverShortage || state.trucksQueued > 0) {
      const qTxt = state.driverShortage
        ? `No driver (${state.driverShortage.driversOnShift}/${state.driverShortage.required}) · Queue ${state.trucksQueued}`
        : `Quay Truck Queue: ${state.trucksQueued}`;
      const qLbl = this.makeLabelSprite(qTxt, 'rgba(120,53,15,0.94)', '#f59e0b', '#fef3c7');
      if (qLbl) {
        qLbl.position.set(layout.berthCenterX('B2'), 12, 24);
        this.scenarioGroup.add(qLbl);
        this.tempObjects.push(qLbl);
      }
    }
    if (state.lowFuelTrucks.size > 0) {
      const fLbl = this.makeLabelSprite(`FUEL LOW: ${[...state.lowFuelTrucks].slice(0, 3).join(', ')}`, 'rgba(120,53,15,0.94)', '#f59e0b', '#fde68a');
      if (fLbl) {
        fLbl.position.set(35, 11, 36);
        this.scenarioGroup.add(fLbl);
        this.tempObjects.push(fLbl);
      }
    }

    // 6. Camera follow nudge on major decision event (respects 5s user-input cooldown)
    if (this.followEvents && (Date.now() - this._lastUserInputAt > 5000) && state.lastDecision && state.lastDecision.t >= Math.max(0, state.tSec - 90)) {
      this.nudgeCameraToEntity(state.lastDecision.entityId, state.lastDecision.data);
    }
  }

  nudgeCameraToEntity(entityId, data = {}) {
    if (!this.THREE || !this.app?.engine?.controls || !this.app?.engine?.camera) return;
    if (Date.now() - this._lastUserInputAt < 5000) return;

    let x = layout.berthCenterX('B2');
    let z = -6;
    const berthId = data.berthId || (String(entityId || '').startsWith('B') ? entityId : null);
    if (berthId) {
      x = layout.berthCenterX(berthId);
      z = -10;
    } else if (this.app?.cranes?.cranes?.has(entityId)) {
      const p = this.app.cranes.cranes.get(entityId).group.position;
      x = p.x; z = p.z;
    } else if (this.app?.fleet?.ships?.has(entityId)) {
      const p = this.app.fleet.ships.get(entityId).group.position;
      x = p.x; z = p.z;
    }

    const cam = this.app.engine.camera;
    cam.near = 0.5;
    cam.far = 4000;
    cam.updateProjectionMatrix();

    // Wide framing including neighboring berth, ship, and crane
    this.cameraTargetGoal = new this.THREE.Vector3(x, 4, z);
    this.cameraPosGoal = new this.THREE.Vector3(x + 85, 78, z + 115);
    this.cameraLerpActive = true;
  }

  mountUI() {
    if (typeof document === 'undefined' || !this.app?.container) return;

    // 1. Compact single-row Scenario Control Bar docked below the top toolbar (top:52px so Mode/presets are never covered)
    this.bannerEl = document.createElement('div');
    this.bannerEl.id = 'twin-scenario-banner';
    this.bannerEl.style.cssText = 'position:absolute;top:52px;left:12px;right:12px;z-index:34;background:rgba(8,24,38,0.92);border:1.5px solid #f59e0b;color:#fff;padding:5px 10px;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,0.45);display:flex;flex-direction:column;gap:4px;font-size:11.5px;';
    this.bannerEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:6px">
          <span style="background:#f59e0b;color:#081826;padding:1px 7px;border-radius:10px;font-weight:700;font-size:10.5px">SANDBOX: ${escHtml(this.scenarioName)} - live data not affected</span>
          <span id="sc-clock-lbl" style="font-family:'JetBrains Mono',monospace;color:#2bd4e8;font-weight:700">t=00:00</span>
          <span id="sc-queue-badge" style="font-family:'JetBrains Mono',monospace;background:#0d2438;border:1px solid #1f364d;padding:1px 6px;border-radius:8px;color:#fde68a">Waiting: 0</span>
        </div>
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">
          <button type="button" id="sc-play-btn" class="btn btn-primary sm" style="font-size:10.5px;padding:2px 7px">Pause</button>
          <button type="button" id="sc-stop-btn" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 6px">Stop</button>
          <button type="button" id="sc-restart-btn" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 6px">Restart</button>
          <button type="button" class="btn btn-secondary sm sc-spd-btn" data-spd="1" style="font-size:10.5px;padding:2px 6px;background:#2bd4e8;color:#081826">1x</button>
          <button type="button" class="btn btn-secondary sm sc-spd-btn" data-spd="2" style="font-size:10.5px;padding:2px 6px">2x</button>
          <button type="button" class="btn btn-secondary sm sc-spd-btn" data-spd="4" style="font-size:10.5px;padding:2px 6px">4x</button>
          <button type="button" id="sc-policy-portsync" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 7px;background:#00e5a3;color:#081826">PortSync</button>
          <button type="button" id="sc-policy-manual" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 7px">Replay Manual</button>
          <label style="display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:#cbd5e1;cursor:pointer">
            <input type="checkbox" id="sc-follow-toggle"> Follow
          </label>
          <label style="display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:#cbd5e1;cursor:pointer">
            <input type="checkbox" id="sc-split-toggle"> Split
          </label>
          <button type="button" id="sc-details-btn" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 7px;border-color:#2bd4e8;color:#2bd4e8">Details below</button>
          <button type="button" id="sc-collapse-btn" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 6px" title="Collapse/Expand bar">▲</button>
          <button type="button" id="sc-exit-btn" class="btn btn-secondary sm" style="font-size:10.5px;padding:2px 8px;background:#ef4444;border-color:#ef4444;color:#fff">Exit</button>
        </div>
      </div>
      <div id="sc-scrub-wrap" style="position:relative;display:flex;align-items:center;gap:8px">
        <div style="position:relative;flex:1;height:14px;display:flex;align-items:center">
          <div id="sc-event-markers" style="position:absolute;left:0;right:0;top:2px;height:5px;pointer-events:none"></div>
          <input type="range" id="sc-scrub-bar" min="0" max="3600" step="10" value="0" style="width:100%;position:relative;z-index:2;cursor:pointer">
        </div>
      </div>
    `;
    this.app.container.appendChild(this.bannerEl);

    // 2. Sticky live decision ticker on canvas
    this.tickerEl = document.createElement('div');
    this.tickerEl.id = 'twin-scenario-ticker';
    this.tickerEl.style.cssText = 'position:absolute;bottom:14px;left:50%;transform:translateX(-50%);z-index:37;background:rgba(8,24,38,0.92);border:1px solid rgba(43,212,232,0.5);color:#e2e8f0;padding:6px 14px;border-radius:8px;font-size:12px;font-family:"JetBrains Mono",monospace;max-width:min(860px,92%);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    this.tickerEl.textContent = 't=00:00 Scenario initialized — replaying PortSync policy.';
    this.app.container.appendChild(this.tickerEl);

    // Wire banner controls
    this.bannerEl.querySelector('#sc-play-btn').onclick = () => this.togglePlay();
    this.bannerEl.querySelector('#sc-stop-btn').onclick = () => this.stop();
    this.bannerEl.querySelector('#sc-restart-btn').onclick = () => this.restart();
    this.bannerEl.querySelector('#sc-exit-btn').onclick = () => this.exit(true);
    this.bannerEl.querySelector('#sc-policy-portsync').onclick = () => this.setPolicy('portSync');
    this.bannerEl.querySelector('#sc-policy-manual').onclick = () => this.setPolicy('manual');
    this.bannerEl.querySelector('#sc-follow-toggle').onchange = (e) => {
      this.followEvents = Boolean(e.target.checked);
    };
    const splitToggle = this.bannerEl.querySelector('#sc-split-toggle');
    if (splitToggle) {
      splitToggle.onchange = (e) => this.sandbox.setSplitView(this.app, Boolean(e.target.checked));
    }
    const detailsBtn = this.bannerEl.querySelector('#sc-details-btn');
    if (detailsBtn) {
      detailsBtn.onclick = () => this.panelEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const collapseBtn = this.bannerEl.querySelector('#sc-collapse-btn');
    if (collapseBtn) {
      collapseBtn.onclick = () => {
        this.bannerCollapsed = !this.bannerCollapsed;
        const wrap = this.bannerEl.querySelector('#sc-scrub-wrap');
        if (wrap) wrap.style.display = this.bannerCollapsed ? 'none' : 'flex';
        collapseBtn.textContent = this.bannerCollapsed ? '▼' : '▲';
      };
    }
    this.bannerEl.querySelectorAll('.sc-spd-btn').forEach(b => {
      b.onclick = () => this.setSpeed(Number(b.dataset.spd));
    });
    this.bannerEl.querySelector('#sc-scrub-bar').oninput = (e) => {
      this.isPlaying = false;
      this.bannerEl.querySelector('#sc-play-btn').textContent = 'Play';
      this.seekTo(Number(e.target.value));
    };

    this.renderTimelineMarkers();
    this.updatePolicyButtons();
    this.updateSpeedButtons();

    // 3. "How PortSync Handled It" scrollable panel below the canvas
    this.mountExplanationPanel();
  }

  renderTimelineMarkers() {
    const wrap = this.bannerEl?.querySelector('#sc-event-markers');
    if (!wrap) return;
    wrap.innerHTML = this.timeline
      .filter(ev => ev.type !== 'KPI_SAMPLE' && ev.type !== 'CONTAINER_MOVE')
      .map(ev => {
        const pct = Math.min(100, Math.max(0, (ev.t / SIM_DURATION_SEC) * 100));
        const col = EVENT_COLORS[ev.type] || '#94a3b8';
        return `<span title="${escHtml(formatSimTime(ev.t) + ' ' + ev.type)}" style="position:absolute;left:${pct.toFixed(1)}%;width:3px;height:8px;background:${col};border-radius:1px"></span>`;
      }).join('');
  }

  updateSpeedButtons() {
    this.bannerEl?.querySelectorAll('.sc-spd-btn').forEach(b => {
      const active = Number(b.dataset.spd) === this.speed;
      b.style.background = active ? '#2bd4e8' : '';
      b.style.color = active ? '#081826' : '';
    });
  }

  updatePolicyButtons() {
    const ps = this.bannerEl?.querySelector('#sc-policy-portsync');
    const mn = this.bannerEl?.querySelector('#sc-policy-manual');
    if (ps) {
      ps.style.background = this.policy === 'portSync' ? '#00e5a3' : '';
      ps.style.color = this.policy === 'portSync' ? '#081826' : '';
    }
    if (mn) {
      mn.style.background = this.policy === 'manual' ? '#ff4d4f' : '';
      mn.style.color = this.policy === 'manual' ? '#fff' : '';
    }
  }

  mountExplanationPanel() {
    if (typeof document === 'undefined' || !this.app?.container?.parentNode) return;
    const exp = this.result?.explanation || { affected: [], steps: [], decisions: [], kpiBeforeAfter: {} };
    const kpiBA = exp.kpiBeforeAfter || {};
    const mKpi = kpiBA.manual || this.result?.baselineKPIs || {};
    const pKpi = kpiBA.portSync || this.result?.portsyncKPIs || {};
    const pctSaved = mKpi.avgShipTurnaroundMin > 0
      ? Math.round(((mKpi.avgShipTurnaroundMin - pKpi.avgShipTurnaroundMin) / mKpi.avgShipTurnaroundMin) * 100)
      : 0;

    this.panelEl = document.createElement('section');
    this.panelEl.id = 'twin-scenario-panel';
    this.panelEl.style.cssText = 'margin-top:14px;background:#081826;border:1px solid #1f364d;border-radius:10px;padding:16px;color:#e2e8f0;height:auto;display:flex;flex-direction:column;gap:14px;';
    this.panelEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1f364d;padding-bottom:10px;position:sticky;top:0;background:#081826;z-index:5">
        <h3 style="margin:0;font-size:15px;color:#2bd4e8">How PortSync Handled It — ${escHtml(this.scenarioName)}</h3>
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:11.5px;color:#94a3b8">Synced to replay · Click items to focus or jump</span>
          <button type="button" id="sc-back-to-3d-btn" class="btn btn-secondary sm" style="font-size:11px;padding:3px 9px;border-color:#2bd4e8;color:#2bd4e8">Back to 3D</button>
        </div>
      </div>

      <!-- Verdict Card -->
      <div style="background:#0d2438;border-left:4px solid #00e5a3;border-radius:6px;padding:12px">
        <div style="font-size:14px;font-weight:700;color:#00e5a3">
          PortSync ${escHtml(pKpi.avgShipTurnaroundMin)} min vs Manual ${escHtml(mKpi.avgShipTurnaroundMin)} min per ship (-${pctSaved}%)
        </div>
        <div style="font-size:12.5px;color:#cbd5e1;margin-top:4px">${escHtml(exp.steps?.[exp.steps.length - 1]?.detail || '')}</div>
      </div>

      <!-- What Happened (Affected Entities) -->
      <div>
        <div style="font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:6px;text-transform:uppercase">What Happened (Affected Entities)</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px" id="sc-affected-list">
          ${(exp.affected || []).map(a => `
            <button type="button" class="btn btn-secondary sm sc-affected-btn" data-id="${escHtml(a.id)}" style="font-size:11px;padding:4px 8px;border-color:#2bd4e8">
              <b>${escHtml(a.label)}</b> · ${escHtml(a.impact)}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Step-by-step Decision Log -->
      <div>
        <div style="font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:6px;text-transform:uppercase">Step-by-Step Decision Log</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:40vh;overflow-y:auto" id="sc-steps-list">
          ${(exp.steps || []).map((st, idx) => `
            <div class="sc-step-row" data-t="${st.t}" data-idx="${idx}" style="padding:8px 10px;border-radius:6px;background:#0d2438;border:1px solid #1f364d;cursor:pointer">
              <div style="font-weight:700;color:#2bd4e8;font-size:12px">[${escHtml(formatSimTime(st.t))}] ${escHtml(st.title)}</div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:2px">${escHtml(st.detail)}</div>
            </div>
          `).join('')}
          ${(exp.decisions || []).map(d => `
            <div class="sc-step-row" data-t="${d.t}" style="padding:8px 10px;border-radius:6px;background:#091d2e;border:1px solid #16334a;cursor:pointer">
              <div style="font-weight:700;color:#00e5a3;font-size:12px">[${escHtml(formatSimTime(d.t))}] ${escHtml(d.what)}</div>
              <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px">Why: ${escHtml(d.why)}</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px">Rejected: ${escHtml((d.alternativesRejected || []).join('; '))}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Animated KPI Strip -->
      <div id="sc-kpi-strip" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;font-family:'JetBrains Mono',monospace;font-size:11.5px"></div>

      <!-- Manual vs PortSync KPI Table & Vessel Queue Chart (with moving "now" cursor) -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">
        <div id="sc-comparison-table" style="background:#0d2438;border:1px solid #1f364d;border-radius:6px;padding:10px;overflow-x:auto">
          <table style="width:100%;font-size:11.5px;border-collapse:collapse;font-family:'JetBrains Mono',monospace">
            <thead>
              <tr style="border-bottom:1px solid #1f364d;color:#94a3b8;text-align:left">
                <th style="padding:4px">Metric</th>
                <th style="padding:4px;color:#ff4d4f">Manual FCFS</th>
                <th style="padding:4px;color:#00e5a3">PortSync (Simulated)</th>
              </tr>
            </thead>
            <tbody>
              <tr><td style="padding:4px">Avg Turnaround</td><td style="padding:4px">${escHtml(mKpi.avgShipTurnaroundMin)}m</td><td style="padding:4px;color:#00e5a3;font-weight:700">${escHtml(pKpi.avgShipTurnaroundMin)}m</td></tr>
              <tr><td style="padding:4px">Berth Window SLA</td><td style="padding:4px">${escHtml(mKpi.berthWindowSlaPct)}%</td><td style="padding:4px;color:#00e5a3;font-weight:700">${escHtml(pKpi.berthWindowSlaPct)}%</td></tr>
              <tr><td style="padding:4px">Crane Utilisation</td><td style="padding:4px">${escHtml(mKpi.craneUtilisationPct)}%</td><td style="padding:4px;color:#00e5a3;font-weight:700">${escHtml(pKpi.craneUtilisationPct)}%</td></tr>
              <tr><td style="padding:4px">Fuel & CO2</td><td style="padding:4px">${escHtml(this.result?.metrics?.fuelUsedL?.manual ?? mKpi.fuelUsedL)}L (${escHtml(mKpi.estimatedCo2Tonnes)}t)</td><td style="padding:4px;color:#00e5a3;font-weight:700">${escHtml(this.result?.metrics?.fuelUsedL?.portSync ?? pKpi.fuelUsedL)}L (${escHtml(pKpi.estimatedCo2Tonnes)}t)</td></tr>
            </tbody>
          </table>
        </div>
        <div style="background:#0d2438;border:1px solid #1f364d;border-radius:6px;padding:10px">
          <div style="font-size:11px;color:#94a3b8;margin-bottom:4px">Vessel Queue Over Time (moving "now" cursor)</div>
          <canvas id="sc-queue-chart" width="420" height="120" style="width:100%;height:120px"></canvas>
        </div>
      </div>
    `;

    const host = document.getElementById('twin-scenario-panel-host');
    if (host) {
      host.innerHTML = '';
      host.appendChild(this.panelEl);
    } else {
      this.app.container.parentNode.insertBefore(this.panelEl, this.app.container.nextSibling);
    }

    const backBtn = this.panelEl.querySelector('#sc-back-to-3d-btn');
    if (backBtn) {
      backBtn.onclick = () => this.app.container?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    this.panelEl.querySelectorAll('.sc-affected-btn').forEach(btn => {
      btn.onclick = () => {
        this.followEvents = true;
        this.nudgeCameraToEntity(btn.dataset.id, {});
      };
    });
    this.panelEl.querySelectorAll('.sc-step-row').forEach(row => {
      row.onclick = () => {
        this.seekTo(Number(row.dataset.t) || 0);
      };
    });
  }

  updateUIForTime(state) {
    const clockLbl = this.bannerEl?.querySelector('#sc-clock-lbl');
    if (clockLbl) clockLbl.textContent = `t=${formatSimTime(state.tSec)} / 60:00`;

    const qBadge = this.bannerEl?.querySelector('#sc-queue-badge');
    if (qBadge) qBadge.textContent = `Waiting: ${state.waitingShips.length}`;

    const scrub = this.bannerEl?.querySelector('#sc-scrub-bar');
    if (scrub) scrub.value = String(Math.round(state.tSec));

    if (this.tickerEl && state.lastDecision) {
      this.tickerEl.textContent = `t=${formatSimTime(state.lastDecision.t)} ${state.lastDecision.reason || state.lastDecision.type}`;
    }

    // Highlight active step row
    if (this.panelEl) {
      this.panelEl.querySelectorAll('.sc-step-row').forEach(row => {
        const rt = Number(row.dataset.t) || 0;
        const reached = state.tSec >= rt;
        row.style.borderColor = reached ? '#00e5a3' : '#1f364d';
        row.style.opacity = reached ? '1' : '0.6';
      });

      const strip = this.panelEl.querySelector('#sc-kpi-strip');
      if (strip) {
        const exp = this.result?.explanation?.kpiBeforeAfter || {};
        const m = exp.manual || {};
        const p = exp.portSync || {};
        const cur = state.latestKpiSample || {};
        const cells = [
          ['Turnaround', `${p.avgShipTurnaroundMin}m vs ${m.avgShipTurnaroundMin}m`],
          ['Berth SLA (5-7m)', `${p.berthWindowSlaPct}% vs ${m.berthWindowSlaPct}%`],
          ['Crane Util', `${cur.craneUtilisationPct ?? p.craneUtilisationPct}% vs ${m.craneUtilisationPct}%`],
          ['Truck Idle', `${cur.truckIdlePct ?? p.truckIdlePct}% vs ${m.truckIdlePct}%`],
          ['Dwell Time', `${p.containerDwellMin}m vs ${m.containerDwellMin}m`],
          ['Fuel Cost', `₹${(p.fuelCost || 0).toLocaleString('en-IN')} vs ₹${(m.fuelCost || 0).toLocaleString('en-IN')}`],
          ['CO2', `${p.estimatedCo2Tonnes}t vs ${m.estimatedCo2Tonnes}t`],
          ['Dock Occupancy', `${cur.dockOccupancyPct ?? p.dockOccupancyPct}%`]
        ];
        strip.innerHTML = cells.map(([k, v]) => `
          <div style="background:#0d2438;border:1px solid #1f364d;border-radius:6px;padding:7px 9px">
            <div style="color:#94a3b8;font-size:10.5px">${escHtml(k)}</div>
            <div style="color:#00e5a3;font-weight:700;margin-top:2px">${escHtml(v)}</div>
          </div>
        `).join('');
      }
      this.drawPanelQueueChart(state.tSec);
    }
  }

  drawPanelQueueChart(tSec) {
    const cv = this.panelEl?.querySelector('#sc-queue-chart');
    const qData = this.result?.queueOverTime;
    if (!cv || !qData || !qData.length) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);

    const maxQ = Math.max(6, ...qData.map(d => Math.max(d.manual, d.portSync)));
    const stepX = (w - 30) / Math.max(1, qData.length - 1);

    const drawLine = (key, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      qData.forEach((d, idx) => {
        const x = 15 + idx * stepX;
        const y = (h - 16) - (d[key] / maxQ) * (h - 32);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    drawLine('manual', '#ff4d4f');
    drawLine('portSync', '#00e5a3');

    // Moving "now" cursor synced to replay time
    const nowX = 15 + (Math.min(SIM_DURATION_SEC, Math.max(0, tSec)) / SIM_DURATION_SEC) * (w - 30);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nowX, 6);
    ctx.lineTo(nowX, h - 8);
    ctx.stroke();
  }

  exit(restoreLive = true) {
    this.active = false;
    this.isPlaying = false;
    this.cameraLerpActive = false;

    const canvasEl = this.app?.engine?.renderer?.domElement;
    if (canvasEl) {
      canvasEl.removeEventListener('pointerdown', this._userCancelFollow);
      canvasEl.removeEventListener('wheel', this._userCancelFollow);
    }

    this.disposeVariantMaterials();
    this.clearScenarioOverlays();
    if (this.scenarioGroup && this.app?.engine?.scene) {
      this.app.engine.scene.remove(this.scenarioGroup);
      this.scenarioGroup = null;
    }
    this.sandbox.exit(this.app, this.savedLiveSnapshot);

    if (this.bannerEl?.parentNode) this.bannerEl.parentNode.removeChild(this.bannerEl);
    if (this.tickerEl?.parentNode) this.tickerEl.parentNode.removeChild(this.tickerEl);
    if (this.panelEl?.parentNode) this.panelEl.parentNode.removeChild(this.panelEl);
    this.bannerEl = null;
    this.tickerEl = null;
    this.panelEl = null;

    if (this.app?.cranes) this.app.cranes.scenarioSpeedFactor = 1.0;
    if (this.app?.ui && typeof this.app.ui.setMonsoonState === 'function') {
      this.app.ui.setMonsoonState(this.wasMonsoonBefore);
    }

    if (restoreLive) {
      if (this.scenario) {
        this.scenario.isSimulationMode = false;
      }
      if (this.savedLiveSnapshot && this.app?.orchestrator) {
        this.app.orchestrator.snapToSnapshot(this.savedLiveSnapshot, { directPlace: true });
      }
      if (typeof fetch === 'function' && this.app && !this.app.isDisposed) {
        fetch('/api/twin')
          .then(r => (r.ok ? r.json() : null))
          .then(snap => {
            if (snap && this.app && !this.app.isDisposed && !this.active && this.app.orchestrator) {
              this.app.orchestrator.snapToSnapshot(snap, { directPlace: true });
            }
          })
          .catch(() => {});
      }
    }
  }

  dispose() {
    this.exit(false);
    this.savedLiveSnapshot = null;
    this.result = null;
    this.timeline = [];
  }
}
