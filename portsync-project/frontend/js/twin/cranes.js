/**
 * cranes.js - Ship-to-Shore (STS) Quay Cranes with World-Space Kinematics & Event-Driven Transfers
 * 
 * - Each crane derives its berth from live data (crane.berth_id) and matches active docked ships.
 * - Kinematics operate in WORLD space and convert to boomPivot-local space via boomPivot.worldToLocal().
 * - Gantry slides along X on its berth's rail segment; trolley Z is clamped to real GLB boom limits (-13m .. 33.5m).
 * - Real state machine: IDLE -> MOVE_TO_PICKUP -> LOWER -> GRAB -> HOIST -> TRAVERSE -> LOWER_DROP -> RELEASE -> HOIST_EMPTY -> IDLE.
 * - Zero container floating or visible without an active transfer.
 */

import { modelLibrary } from './modelLibrary.js';
import { layout, QUAY_ROAD_Z, QUAY_EDGE_Z } from './layout.js';

export class CraneFleet {
  constructor(scene, assets, app) {
    this.scene = scene;
    this.assets = assets;
    this.app = app;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);

    this.group = new this.THREE.Group();
    this.group.name = 'quay_cranes';
    this.scene.add(this.group);

    this.cranes = new Map(); // id -> craneObject
    this.extraCranesOffline = 0;
    this.queuedExportIds = new Set();
    this.queuedTransferIds = new Set();
    this.exportLoadingBadge = null;
    this.qualityTier = 'High';
    this.lastSnapshot = null;

    // Reusable math vectors & Box3 to guarantee zero heap allocation in frame loop
    this.tempVec = new this.THREE.Vector3();
    this.tempVec2 = new this.THREE.Vector3();
    this.tempBox = new this.THREE.Box3();
    this.slotWorldPos = new this.THREE.Vector3();

    // Boom physical limits in world coordinates (crane group at Z = 10m)
    // GLB QuayCrane bounding box spans [-23.86m, +23.86m] relative to group center
    this.BOOM_BACK_REACH_WORLD_Z = -13.0; // Reach over truck road (Z = 6m)
    this.BOOM_TIP_WORLD_Z = 33.5;         // Seaward boom tip over ship cargo hold

    this.initCraneMaterials();
  }

  initCraneMaterials() {
    const THREE = this.THREE;
    this.craneSteelMat = new THREE.MeshLambertMaterial({ color: 0x3b6e8c });
    this.craneIdleMat = new THREE.MeshLambertMaterial({ color: 0x3b6e8c });
    this.craneActiveMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
    this.craneOfflineMat = new THREE.MeshLambertMaterial({ color: 0x9ca3af });
    this.craneLegMat = new THREE.MeshLambertMaterial({ color: 0x274c5e });
    this.craneMaintSteelMat = new THREE.MeshLambertMaterial({ color: 0xc8412f });
    this.spreaderMat = new THREE.MeshLambertMaterial({ color: 0xf39c12 });
    this.cableMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    this.activeBeaconMat = new THREE.MeshBasicMaterial({ color: 0x00e5a3 });
    this.idleBeaconMat = new THREE.MeshBasicMaterial({ color: 0x2bd4e8 });
    this.maintBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

    // Shared procedural geometries for trolley, spreader, cables, and carried container
    this.trolleyGeom = new THREE.BoxGeometry(3.8, 1.4, 3.8);
    this.spreaderGeom = new THREE.BoxGeometry(6.4, 1.2, 2.6);
    this.cableGeom = new THREE.CylinderGeometry(0.05, 0.05, 1, 4);
    this.spreaderContGeom = new THREE.BoxGeometry(6.06, 2.59, 2.44);
  }

  setQualityTier(tier) {
    this.qualityTier = tier || 'High';
  }

  getLiveStatusMap() {
    const map = {};
    for (const [id, cObj] of this.cranes.entries()) {
      map[id] = {
        hasTransfer: !!(cObj.activeTransfer || cObj.eventQueue.length > 0),
        state: cObj.state
      };
    }
    return map;
  }

  createStatusSprite() {
    const THREE = this.THREE;
    const mat = new THREE.SpriteMaterial({ transparent: true, depthTest: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(18, 4.2, 1);
    sprite.position.set(0, 39.5, 4);
    return sprite;
  }

  updateStatusSprite(cObj, text) {
    if (!cObj || !cObj.statusSprite) return;
    const isWorking = cObj.state !== 'IDLE' && cObj.data.status !== 'Maintenance' && cObj.data.status !== 'Breakdown';
    const shouldShow = (this.qualityTier !== 'Low') || isWorking;
    cObj.statusSprite.visible = shouldShow;
    if (!shouldShow || cObj.statusLabelText === text) return;
    cObj.statusLabelText = text;

    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 68;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isOff = text.includes('offline');
    const isWait = text.includes('waiting');
    ctx.fillStyle = isOff ? 'rgba(127, 29, 29, 0.90)' : (isWait ? 'rgba(120, 53, 15, 0.90)' : (isWorking ? 'rgba(12, 74, 110, 0.92)' : 'rgba(15, 23, 42, 0.82)'));
    ctx.strokeStyle = isOff ? '#f87171' : (isWait ? '#fbbf24' : (isWorking ? '#38bdf8' : '#64748b'));
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(6, 6, 308, 56, 14);
    else ctx.rect(6, 6, 308, 56);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 160, 35);

    const THREE = this.THREE;
    if (cObj.statusSprite.material.map) {
      cObj.statusSprite.material.map.dispose();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    cObj.statusSprite.material.map = tex;
    cObj.statusSprite.material.needsUpdate = true;
  }

  async createCraneMesh(craneData, index) {
    const THREE = this.THREE;
    const craneGroup = new THREE.Group();
    craneGroup.name = `crane_${craneData.id}`;

    let boomPivot = null;
    let trolleyGroup = null;
    let spreaderGroup = null;
    let cableMeshes = [];

    let minTrolleyWorldZ = this.BOOM_BACK_REACH_WORLD_Z;
    let maxTrolleyWorldZ = this.BOOM_TIP_WORLD_Z;
    let trolleyMesh = null;

    // 1. Try separated QuayCrane GLB from modelLibrary
    const glbCrane = await modelLibrary.getQuayCrane();
    if (glbCrane) {
      craneGroup.add(glbCrane);
      // Measure GLB boom tip & back-reach in world Z (craneGroup sits at Z = 10m)
      this.tempBox.setFromObject(glbCrane);
      if (isFinite(this.tempBox.min.z) && isFinite(this.tempBox.max.z)) {
        minTrolleyWorldZ = Math.max(-14.0, 10 + this.tempBox.min.z + 1.0);
        maxTrolleyWorldZ = Math.min(34.0, 10 + this.tempBox.max.z - 1.0);
      }

      // Kinematic boom pivot / trolley / spreader / 4 cables for GLB crane
      boomPivot = new THREE.Group();
      boomPivot.position.set(0, 24, 8);
      craneGroup.add(boomPivot);

      trolleyGroup = new THREE.Group();
      trolleyMesh = new THREE.Mesh(this.trolleyGeom, this.craneIdleMat);
      trolleyMesh.castShadow = true;
      trolleyGroup.add(trolleyMesh);
      boomPivot.add(trolleyGroup);

      spreaderGroup = new THREE.Group();
      const spreader = new THREE.Mesh(this.spreaderGeom, this.spreaderMat);
      spreaderGroup.add(spreader);

      const cablePositions = [[-2.8, 0, -1], [2.8, 0, -1], [-2.8, 0, 1], [2.8, 0, 1]];
      cablePositions.forEach(cp => {
        const cMesh = new THREE.Mesh(this.cableGeom, this.cableMat);
        spreaderGroup.add(cMesh);
        cableMeshes.push({ mesh: cMesh, offset: cp });
      });

      trolleyGroup.add(spreaderGroup);
    } else {
      // Procedural STS Quay Crane Fallback
      const legGeom = new THREE.BoxGeometry(1.6, 26, 1.6);
      const legPositions = [[-6, 13, 0], [6, 13, 0], [-6, 13, 16], [6, 13, 16]];
      legPositions.forEach(lp => {
        const leg = new THREE.Mesh(legGeom, this.craneLegMat);
        leg.position.set(...lp);
        leg.castShadow = true;
        craneGroup.add(leg);
      });

      const beam1 = new THREE.Mesh(new THREE.BoxGeometry(14, 2.5, 2.5), this.craneSteelMat);
      beam1.position.set(0, 24, 0);
      const beam2 = new THREE.Mesh(new THREE.BoxGeometry(14, 2.5, 2.5), this.craneSteelMat);
      beam2.position.set(0, 24, 16);
      craneGroup.add(beam1);
      craneGroup.add(beam2);

      const house = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 12), this.craneSteelMat);
      house.position.set(0, 28, 4);
      house.castShadow = true;
      craneGroup.add(house);

      boomPivot = new THREE.Group();
      boomPivot.position.set(0, 26, 10);

      const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 38), this.craneSteelMat);
      boom.position.set(0, 0, 19);
      boom.castShadow = true;
      boomPivot.add(boom);

      trolleyGroup = new THREE.Group();
      trolleyMesh = new THREE.Mesh(this.trolleyGeom, this.craneIdleMat);
      trolleyGroup.add(trolleyMesh);

      spreaderGroup = new THREE.Group();
      const spreader = new THREE.Mesh(this.spreaderGeom, this.spreaderMat);
      spreaderGroup.add(spreader);

      const cablePositions = [[-2.8, 0, -1], [2.8, 0, -1], [-2.8, 0, 1], [2.8, 0, 1]];
      cablePositions.forEach(cp => {
        const cMesh = new THREE.Mesh(this.cableGeom, this.cableMat);
        spreaderGroup.add(cMesh);
        cableMeshes.push({ mesh: cMesh, offset: cp });
      });

      trolleyGroup.add(spreaderGroup);
      boomPivot.add(trolleyGroup);
      craneGroup.add(boomPivot);
    }

    // Status Indicator Beacon & Floating Status Label
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), this.activeBeaconMat);
    beacon.position.set(0, 36, 4);
    craneGroup.add(beacon);

    const statusSprite = this.createStatusSprite();
    craneGroup.add(statusSprite);

    // Spreader-mounted Container (strictly hidden while idle; shown ONLY during active transfer)
    let spreaderContainer = null;
    if (spreaderGroup) {
      spreaderContainer = new THREE.Mesh(this.spreaderContGeom, new THREE.MeshLambertMaterial({ color: 0x134e4a }));
      spreaderContainer.position.set(0, -1.9, 0);
      spreaderContainer.castShadow = true;
      spreaderContainer.visible = false;
      spreaderGroup.add(spreaderContainer);
    }

    // Determine berth association from data
    const berthId = craneData.berth_id || craneData.berth || layout.berthIdByIndex(index);
    const berthIndex = layout.berthIndexById(berthId);
    const berthCenterX = layout.berthCenterX(berthIndex);

    // Rail runs at Z = 10m
    craneGroup.position.set(berthCenterX, 0, 10);

    return {
      id: craneData.id,
      index,
      berthId,
      berthIndex,
      group: craneGroup,
      boomPivot,
      trolleyGroup,
      trolleyMesh,
      spreaderGroup,
      cableMeshes,
      spreaderContainer,
      beacon,
      statusSprite,
      statusLabelText: '',
      minTrolleyWorldZ,
      maxTrolleyWorldZ,
      data: craneData,
      // State Machine Properties
      state: 'IDLE',
      stateTimer: 0,
      stateStartX: berthCenterX,
      stateStartY: 20.0,
      stateStartZ: QUAY_ROAD_Z,
      activeTransfer: null,
      eventQueue: [],
      // Live World Coordinates of crane components
      currentGantryX: berthCenterX,
      currentTrolleyWorldZ: QUAY_ROAD_Z, // Rest position over quay road (Z = 6m)
      currentSpreaderWorldY: 20.0,       // Travel height
      hasActiveShip: false
    };
  }

  /**
   * Queue a transfer event emitted by ContainerManager or scenario orchestrator.
   */
  queueTransfer(event) {
    if (!event || !event.berthId) return;
    if (event.containerId && this.queuedTransferIds.has(event.containerId)) return;
    const berthIdx = layout.berthIndexById(event.berthId);
    let assignedCrane = null;

    for (const cObj of this.cranes.values()) {
      if (cObj.berthId === event.berthId || cObj.berthIndex === berthIdx) {
        assignedCrane = cObj;
        break;
      }
    }

    if (assignedCrane) {
      if (event.containerId) this.queuedTransferIds.add(event.containerId);
      assignedCrane.eventQueue.push({ ...event, truckDispatched: false });
    }
  }

  ensureExportLoadingBadge() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
    if (!this.exportLoadingBadge) {
      let badge = document.getElementById('twin-export-loading-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'twin-export-loading-badge';
        badge.style.cssText = `
          position: absolute; bottom: 48px; right: 16px; z-index: 25;
          background: rgba(8, 24, 38, 0.92); border: 1px solid rgba(43, 212, 232, 0.45);
          color: #2bd4e8; padding: 6px 12px; border-radius: 6px; font-size: 12px;
          font-family: 'IBM Plex Sans', sans-serif; font-weight: 600; display: none;
          box-shadow: 0 4px 12px rgba(0,0,0,0.4); pointer-events: none;
        `;
        const container = document.getElementById('tw') || document.body;
        container.appendChild(badge);
      }
      this.exportLoadingBadge = badge;
    }
    return this.exportLoadingBadge;
  }

  updateLoadingBadge(vm) {
    const badge = this.ensureExportLoadingBadge();
    if (!badge) return;
    const list = (vm && Array.isArray(vm.loadingVessels)) ? vm.loadingVessels : [];
    if (list.length > 0) {
      badge.innerHTML = list.map(v => `<div>${v.text}</div>`).join('');
      badge.style.display = 'block';
    } else {
      badge.style.display = 'none';
      badge.textContent = '';
    }
  }

  updateExportLoadingBadge() {
    // Driven solely by snapshot viewModel via updateLoadingBadge(vm)
  }

  resetExportQueueForShip(vesselId) {
    for (const cObj of this.cranes.values()) {
      if (cObj.activeTransfer && (!vesselId || cObj.activeTransfer.vesselId === vesselId || cObj.activeTransfer.shipId === vesselId)) {
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
        this.queuedExportIds.delete(cObj.activeTransfer.containerId);
        cObj.activeTransfer = null;
        cObj.state = 'IDLE';
        cObj.stateTimer = 0;
      }
      if (cObj.eventQueue.length > 0) {
        cObj.eventQueue = cObj.eventQueue.filter(q => {
          const match = !vesselId || q.vesselId === vesselId || q.shipId === vesselId;
          if (match) this.queuedExportIds.delete(q.containerId);
          return !match;
        });
      }
    }
  }

  resetAllExportQueues() {
    this.resetExportQueueForShip(null);
    this.queuedExportIds.clear();
  }

  queueExportTransfer(event) {
    if (!event || !event.containerId) return;
    if (this.queuedExportIds.has(event.containerId)) return;

    const berthId = event.berthId || 'B1';
    const berthIdx = layout.berthIndexById(berthId);
    let assignedCrane = null;
    for (const cObj of this.cranes.values()) {
      if (cObj.berthId === berthId || cObj.berthIndex === berthIdx) {
        assignedCrane = cObj;
        break;
      }
    }
    if (!assignedCrane) return;

    this.queuedExportIds.add(event.containerId);
    assignedCrane.eventQueue.push({
      ...event,
      type: 'LOAD',
      direction: 'export',
      berthId,
      truckDispatched: false
    });
  }

  onShipDeparting(shipId, berthId, shipObj) {
    const berthIdx = layout.berthIndexById(berthId || 'B1');
    const pastGrabStates = new Set(['HOIST', 'TRAVERSE', 'LOWER_DROP', 'RELEASE']);

    for (const cObj of this.cranes.values()) {
      const sameBerth = (cObj.berthId === berthId || cObj.berthIndex === berthIdx);
      const t = cObj.activeTransfer;
      const matchesShip = t && (t.shipId === shipId || t.vesselId === shipId || sameBerth);

      if (t && matchesShip) {
        if (pastGrabStates.has(cObj.state)) {
          if (t.type === 'LOAD' && this.app && this.app.containers) {
            this.app.containers.completeExportLoad(t.containerId, shipObj);
          } else if (this.app && this.app.containers) {
            this.app.containers.setContainerCarried(t.containerId, false);
          }
        } else {
          if (t.type === 'LOAD' && this.app && this.app.containers) {
            this.app.containers.cancelExportLoad(t.containerId);
          } else if (this.app && this.app.containers) {
            this.app.containers.setContainerCarried(t.containerId, false);
          }
        }
        this.queuedExportIds.delete(t.containerId);
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
        cObj.activeTransfer = null;
        cObj.state = 'IDLE';
        cObj.stateTimer = 0;
      }

      if (cObj.eventQueue.length > 0) {
        const remaining = [];
        for (const q of cObj.eventQueue) {
          const qMatch = (q.shipId === shipId || q.vesselId === shipId || sameBerth);
          if (qMatch) {
            this.queuedExportIds.delete(q.containerId);
            if (q.type === 'LOAD' && this.app && this.app.containers) {
              this.app.containers.cancelExportLoad(q.containerId);
            }
          } else {
            remaining.push(q);
          }
        }
        cObj.eventQueue = remaining;
      }
    }
    this.updateExportLoadingBadge();
  }

  async updateCranes(cranesData, berthsData, shipsData) {
    this.extraCranesOffline = (window.SC && window.SC.cd) ? parseInt(window.SC.cd, 10) : 0;
    const activeIds = new Set();
    const list = Array.isArray(cranesData) ? cranesData : [];

    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      activeIds.add(c.id);

      let cObj = this.cranes.get(c.id);
      if (!cObj) {
        cObj = await this.createCraneMesh(c, i);
        this.group.add(cObj.group);
        this.cranes.set(c.id, cObj);
      }
      cObj.data = c;

      // Update berth assignment from live data
      const berthId = c.berth_id || c.berth || layout.berthIdByIndex(i);
      const berthIndex = layout.berthIndexById(berthId);
      cObj.berthId = berthId;
      cObj.berthIndex = berthIndex;

      // Check whether a ship is actively docked at THAT crane's berth
      cObj.hasActiveShip = (shipsData || []).some(s => {
        if (s.status !== 'Docked') return false;
        const sBerth = s.berth_id || s.berth;
        return sBerth === berthId || layout.berthIndexById(sBerth) === berthIndex;
      });

      // Also verify against live 3D fleet ships
      if (!cObj.hasActiveShip && this.app && this.app.fleet && this.app.fleet.ships) {
        for (const sObj of this.app.fleet.ships.values()) {
          if (sObj.docked && (sObj.data.berth_id === berthId || sObj.data.berth === berthId || layout.berthIndexById(sObj.data.berth_id) === berthIndex)) {
            cObj.hasActiveShip = true;
            break;
          }
        }
      }
    }

    // Prune removed cranes 1:1
    for (const [id, cObj] of this.cranes.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(cObj.group);
        this.cranes.delete(id);
      }
    }
  }

  /**
   * Helper to retrieve docked 3D vessel object for a given berth.
   */
  getDockedShipForBerth(berthId, berthIndex) {
    if (this.app && this.app.fleet && this.app.fleet.ships) {
      for (const sObj of this.app.fleet.ships.values()) {
        if (sObj.docked) {
          const bId = sObj.data.berth_id || sObj.data.berth;
          if (bId === berthId || layout.berthIndexById(bId) === berthIndex) {
            return sObj;
          }
        }
      }
    }
    return null;
  }

  /**
   * Computes the live world position of a container ship slot.
   */
  computeSlotWorldPosition(shipObj, slotIndex, outVec) {
    const bays = [-6.4, 0.0, 6.4, 12.8, 19.2];
    const rows = [-2.6, 0.0, 2.6];
    const tier = Math.floor(slotIndex / 15);
    const subIdx = slotIndex % 15;
    const localX = bays[Math.floor(subIdx / 3)];
    const localZ = rows[subIdx % 3];
    const deckY = (shipObj.deckY !== undefined) ? shipObj.deckY : 11.41;
    const localY = deckY + 1.30 + (tier * 2.59);

    if (shipObj.group) {
      shipObj.group.updateMatrixWorld(true);
      outVec.set(localX, localY, localZ);
      outVec.applyMatrix4(shipObj.group.matrixWorld);
    } else {
      const center = layout.getShipCenter(shipObj);
      outVec.set(center.x + localX, center.y + localY, center.z + localZ);
    }
    return outVec;
  }

  beginState(cObj, nextState) {
    cObj.state = nextState;
    cObj.stateTimer = 0;
    cObj.stateStartX = cObj.currentGantryX;
    cObj.stateStartY = cObj.currentSpreaderWorldY;
    cObj.stateStartZ = cObj.currentTrolleyWorldZ;
  }

  easeStep(cObj, duration, targetX, targetY, targetZ) {
    const t = duration > 0 ? Math.min(1.0, cObj.stateTimer / duration) : 1.0;
    const e = t * t * (3.0 - 2.0 * t); // Smoothstep easing
    cObj.currentGantryX = cObj.stateStartX + (targetX - cObj.stateStartX) * e;
    cObj.currentSpreaderWorldY = cObj.stateStartY + (targetY - cObj.stateStartY) * e;
    cObj.currentTrolleyWorldZ = cObj.stateStartZ + (targetZ - cObj.stateStartZ) * e;
    return t >= 1.0;
  }

  notifyHeaderChip() {
    if (typeof window !== 'undefined' && typeof window.updateTwinHeaderChips === 'function' && this.lastSnapshot) {
      window.updateTwinHeaderChips(this.lastSnapshot);
    }
  }

  /**
   * Frame update loop: drives gantry, trolley, and hoist in world coordinates with time-based easing (~5.9s/cycle at 1x).
   */
  update(dt, timeSec, vehiclesFleet) {
    const effDt = dt * (this.scenarioSpeedFactor || 1.0);
    dt = effDt;
    let craneIdx = 0;
    const D = {
      MOVE_TO_PICKUP: 0.70,
      LOWER: 0.80,
      GRAB: 0.40,
      HOIST: 0.85,
      TRAVERSE: 1.00,
      LOWER_DROP: 0.80,
      RELEASE: 0.40,
      HOIST_EMPTY: 0.65
    };

    for (const cObj of this.cranes.values()) {
      const isExtraOffline = craneIdx < this.extraCranesOffline;
      const isMaint = (cObj.data.status === 'Maintenance' || cObj.data.status === 'Breakdown') || isExtraOffline;
      const berthCenterX = layout.berthCenterX(cObj.berthIndex);
      const minRailX = layout.berthMinX(cObj.berthIndex) + 12.0;
      const maxRailX = layout.berthMaxX(cObj.berthIndex) - 12.0;
      const minZ = cObj.minTrolleyWorldZ !== undefined ? cObj.minTrolleyWorldZ : this.BOOM_BACK_REACH_WORLD_Z;
      const maxZ = cObj.maxTrolleyWorldZ !== undefined ? cObj.maxTrolleyWorldZ : this.BOOM_TIP_WORLD_Z;

      const fleet = vehiclesFleet || (this.app && this.app.vehicles);
      const dockedShip = this.getDockedShipForBerth(cObj.berthId, cObj.berthIndex);
      const hasShip = cObj.hasActiveShip && (dockedShip !== null);

      if (isMaint) {
        if (cObj.activeTransfer) {
          cObj.eventQueue.unshift(cObj.activeTransfer);
          cObj.activeTransfer = null;
        }
        if (cObj.boomPivot) cObj.boomPivot.rotation.x = -Math.PI / 4.2;
        if (cObj.trolleyMesh) cObj.trolleyMesh.material = this.craneOfflineMat;
        cObj.beacon.material = this.maintBeaconMat;
        cObj.beacon.visible = (Math.sin(timeSec * 8) > 0);
        cObj.state = 'IDLE';
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
        this.updateStatusSprite(cObj, `${cObj.id}: offline`);
        craneIdx++;
        continue;
      }

      if (cObj.boomPivot) cObj.boomPivot.rotation.x = 0;

      // STATE MACHINE EXECUTION
      if (cObj.state === 'IDLE') {
        if (cObj.trolleyMesh) cObj.trolleyMesh.material = this.craneIdleMat;
        cObj.beacon.material = this.idleBeaconMat;
        cObj.beacon.visible = true;
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;

        cObj.currentGantryX += (berthCenterX - cObj.currentGantryX) * Math.min(1.0, dt * 2.5);
        cObj.currentTrolleyWorldZ += (QUAY_ROAD_Z - cObj.currentTrolleyWorldZ) * Math.min(1.0, dt * 2.5);
        cObj.currentSpreaderWorldY += (20.0 - cObj.currentSpreaderWorldY) * Math.min(1.0, dt * 2.5);
        this.updateStatusSprite(cObj, `${cObj.id}: idle`);

        if (hasShip && cObj.eventQueue.length > 0) {
          cObj.activeTransfer = cObj.eventQueue.shift();
          const tr = cObj.activeTransfer;
          if (!tr.truckDispatched && fleet && fleet.dispatchQuayTruck) {
            tr.truckDispatched = true;
            const mode = tr.type === 'LOAD' ? 'export' : 'import';
            fleet.dispatchQuayTruck(tr.truckId, cObj.berthId, tr.containerId, tr.containerData, mode);
          }
          this.beginState(cObj, 'MOVE_TO_PICKUP');
          this.notifyHeaderChip();
        }
      } else {
        if (cObj.trolleyMesh) cObj.trolleyMesh.material = this.craneActiveMat;
        cObj.beacon.material = this.activeBeaconMat;
        cObj.beacon.visible = true;
        const transfer = cObj.activeTransfer;

        if (!transfer || !hasShip) {
          cObj.state = 'IDLE';
          cObj.activeTransfer = null;
          if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
          this.notifyHeaderChip();
          craneIdx++;
          continue;
        }

        const shipY = dockedShip.group ? dockedShip.group.position.y : -0.2;
        const travelHeight = Math.max(20.0, shipY + 16.6 + 3.0);
        cObj.stateTimer += dt;

        const quayTruck = (fleet && fleet.getExportTruckAtQuayStop)
          ? fleet.getExportTruckAtQuayStop(cObj.berthId, transfer.containerId)
          : null;
        const assignedTruckId = (fleet && fleet.getAssignedQuayTruckId)
          ? fleet.getAssignedQuayTruckId(cObj.berthId, transfer.containerId)
          : (transfer.truckId || 'TRK');

        let targetX = berthCenterX;
        let targetY = travelHeight;
        let targetZ = QUAY_ROAD_Z;

        if (transfer.type === 'DISCHARGE') {
          this.computeSlotWorldPosition(dockedShip, transfer.slotIndex, this.slotWorldPos);

          if (cObj.state === 'MOVE_TO_PICKUP') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = travelHeight;
            this.updateStatusSprite(cObj, `${cObj.id}: positioning`);
            if (this.easeStep(cObj, D.MOVE_TO_PICKUP, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'LOWER');
            }
          } else if (cObj.state === 'LOWER') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = this.slotWorldPos.y + 1.30;
            this.updateStatusSprite(cObj, `${cObj.id}: lowering`);
            if (this.easeStep(cObj, D.LOWER, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'GRAB');
            }
          } else if (cObj.state === 'GRAB') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = this.slotWorldPos.y + 1.30;
            cObj.currentGantryX = targetX;
            cObj.currentTrolleyWorldZ = targetZ;
            cObj.currentSpreaderWorldY = targetY;
            this.updateStatusSprite(cObj, `${cObj.id}: grabbing`);
            if (cObj.stateTimer >= D.GRAB) {
              if (this.app && this.app.containers) {
                this.app.containers.setContainerCarried(transfer.containerId, true);
              }
              if (cObj.spreaderContainer) {
                cObj.spreaderContainer.visible = true;
                if (this.app && this.app.containers) {
                  const col = this.app.containers.getContainerColor(transfer.containerData || { stage: 0 });
                  cObj.spreaderContainer.material.color.copy(col);
                }
              }
              this.beginState(cObj, 'HOIST');
            }
          } else if (cObj.state === 'HOIST') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = travelHeight;
            this.updateStatusSprite(cObj, `${cObj.id}: hoisting`);
            if (this.easeStep(cObj, D.HOIST, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'TRAVERSE');
            }
          } else if (cObj.state === 'TRAVERSE') {
            targetX = Math.max(minRailX, Math.min(maxRailX, quayTruck ? quayTruck.group.position.x : berthCenterX));
            targetZ = Math.max(minZ, Math.min(maxZ, quayTruck ? quayTruck.group.position.z : QUAY_ROAD_Z));
            targetY = travelHeight;
            const arrived = this.easeStep(cObj, D.TRAVERSE, targetX, targetY, targetZ);
            if (!quayTruck) {
              this.updateStatusSprite(cObj, `${cObj.id}: waiting for ${assignedTruckId || 'truck'}`);
            } else {
              this.updateStatusSprite(cObj, `${cObj.id}: traversing`);
              if (arrived) {
                this.beginState(cObj, 'LOWER_DROP');
              }
            }
          } else if (cObj.state === 'LOWER_DROP') {
            if (!quayTruck) {
              this.updateStatusSprite(cObj, `${cObj.id}: waiting for ${assignedTruckId || 'truck'}`);
            } else {
              targetX = Math.max(minRailX, Math.min(maxRailX, quayTruck.group.position.x));
              targetZ = Math.max(minZ, Math.min(maxZ, quayTruck.group.position.z));
              targetY = 3.2;
              this.updateStatusSprite(cObj, `${cObj.id}: lowering to truck`);
              if (this.easeStep(cObj, D.LOWER_DROP, targetX, targetY, targetZ)) {
                this.beginState(cObj, 'RELEASE');
              }
            }
          } else if (cObj.state === 'RELEASE') {
            targetX = Math.max(minRailX, Math.min(maxRailX, quayTruck ? quayTruck.group.position.x : berthCenterX));
            targetZ = Math.max(minZ, Math.min(maxZ, quayTruck ? quayTruck.group.position.z : QUAY_ROAD_Z));
            targetY = 3.2;
            cObj.currentGantryX = targetX;
            cObj.currentTrolleyWorldZ = targetZ;
            cObj.currentSpreaderWorldY = targetY;
            this.updateStatusSprite(cObj, `${cObj.id}: releasing`);
            if (cObj.stateTimer >= D.RELEASE) {
              if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
              this.queuedTransferIds.delete(transfer.containerId);
              if (this.app && this.app.containers) {
                this.app.containers.setContainerCarried(transfer.containerId, false);
              }
              if (fleet && fleet.onQuayTruckDropped && quayTruck) {
                fleet.onQuayTruckDropped(quayTruck, transfer.containerData);
              } else if (quayTruck && quayTruck.bedContainer) {
                quayTruck.bedContainer.visible = true;
              }
              this.beginState(cObj, 'HOIST_EMPTY');
            }
          } else if (cObj.state === 'HOIST_EMPTY') {
            targetX = berthCenterX;
            targetZ = QUAY_ROAD_Z;
            targetY = 20.0;
            this.updateStatusSprite(cObj, `${cObj.id}: returning`);
            if (this.easeStep(cObj, D.HOIST_EMPTY, targetX, targetY, targetZ)) {
              cObj.state = 'IDLE';
              cObj.activeTransfer = null;
              this.notifyHeaderChip();
            }
          }
        } else if (transfer.type === 'LOAD') {
          this.computeSlotWorldPosition(dockedShip, transfer.slotIndex, this.slotWorldPos);
          const pickupX = Math.max(minRailX, Math.min(maxRailX, quayTruck ? quayTruck.group.position.x : berthCenterX));
          const pickupZ = Math.max(minZ, Math.min(maxZ, quayTruck ? quayTruck.group.position.z : QUAY_ROAD_Z));

          if (cObj.state === 'MOVE_TO_PICKUP') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = travelHeight;
            const arrived = this.easeStep(cObj, D.MOVE_TO_PICKUP, targetX, targetY, targetZ);
            if (!quayTruck) {
              this.updateStatusSprite(cObj, `${cObj.id}: waiting for ${assignedTruckId || 'truck'}`);
            } else {
              this.updateStatusSprite(cObj, `${cObj.id}: positioning`);
              if (arrived) {
                this.beginState(cObj, 'LOWER');
              }
            }
          } else if (cObj.state === 'LOWER') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = 3.2;
            this.updateStatusSprite(cObj, `${cObj.id}: lowering`);
            if (this.easeStep(cObj, D.LOWER, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'GRAB');
            }
          } else if (cObj.state === 'GRAB') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = 3.2;
            cObj.currentGantryX = targetX;
            cObj.currentTrolleyWorldZ = targetZ;
            cObj.currentSpreaderWorldY = targetY;
            this.updateStatusSprite(cObj, `${cObj.id}: grabbing`);
            if (cObj.stateTimer >= D.GRAB) {
              if (fleet && fleet.onExportTruckGrabbed && quayTruck) {
                fleet.onExportTruckGrabbed(quayTruck);
              } else if (quayTruck && quayTruck.bedContainer) {
                quayTruck.bedContainer.visible = false;
              }
              if (cObj.spreaderContainer) {
                cObj.spreaderContainer.visible = true;
                if (this.app && this.app.containers) {
                  const col = this.app.containers.getContainerColor(transfer.containerData || { stage: 0 });
                  cObj.spreaderContainer.material.color.copy(col);
                }
              }
              this.beginState(cObj, 'HOIST');
            }
          } else if (cObj.state === 'HOIST') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = travelHeight;
            this.updateStatusSprite(cObj, `${cObj.id}: hoisting`);
            if (this.easeStep(cObj, D.HOIST, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'TRAVERSE');
            }
          } else if (cObj.state === 'TRAVERSE') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = travelHeight;
            this.updateStatusSprite(cObj, `${cObj.id}: traversing`);
            if (this.easeStep(cObj, D.TRAVERSE, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'LOWER_DROP');
            }
          } else if (cObj.state === 'LOWER_DROP') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = this.slotWorldPos.y + 1.30;
            this.updateStatusSprite(cObj, `${cObj.id}: lowering to ship`);
            if (this.easeStep(cObj, D.LOWER_DROP, targetX, targetY, targetZ)) {
              this.beginState(cObj, 'RELEASE');
            }
          } else if (cObj.state === 'RELEASE') {
            targetX = Math.max(minRailX, Math.min(maxRailX, this.slotWorldPos.x));
            targetZ = Math.max(minZ, Math.min(maxZ, this.slotWorldPos.z));
            targetY = this.slotWorldPos.y + 1.30;
            cObj.currentGantryX = targetX;
            cObj.currentTrolleyWorldZ = targetZ;
            cObj.currentSpreaderWorldY = targetY;
            this.updateStatusSprite(cObj, `${cObj.id}: releasing`);
            if (cObj.stateTimer >= D.RELEASE) {
              if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
              this.queuedExportIds.delete(transfer.containerId);
              if (this.app && this.app.containers) {
                this.app.containers.completeExportLoad(transfer.containerId);
              }
              this.beginState(cObj, 'HOIST_EMPTY');
            }
          } else if (cObj.state === 'HOIST_EMPTY') {
            targetX = berthCenterX;
            targetZ = QUAY_ROAD_Z;
            targetY = 20.0;
            this.updateStatusSprite(cObj, `${cObj.id}: returning`);
            if (this.easeStep(cObj, D.HOIST_EMPTY, targetX, targetY, targetZ)) {
              cObj.state = 'IDLE';
              cObj.activeTransfer = null;
              this.notifyHeaderChip();
            }
          }
        }
      }

      // APPLY WORLD-TO-LOCAL COORDINATE TRANSFORM
      // 1. Move Gantry along X on rail
      cObj.group.position.x = cObj.currentGantryX;
      cObj.group.position.z = 10; // Fixed rail position

      // 2. Convert world target to boomPivot local coordinates
      if (cObj.boomPivot) {
        cObj.group.updateMatrixWorld(true);
        this.tempVec.set(cObj.currentGantryX, cObj.currentSpreaderWorldY, cObj.currentTrolleyWorldZ);
        cObj.boomPivot.worldToLocal(this.tempVec);

        // Clamped local trolley Z and spreader Y
        if (cObj.trolleyGroup) {
          cObj.trolleyGroup.position.z = this.tempVec.z;
        }
        if (cObj.spreaderGroup) {
          cObj.spreaderGroup.position.y = this.tempVec.y;

          // Update hoist cable geometries
          const cableLength = Math.max(1.0, -this.tempVec.y);
          cObj.cableMeshes.forEach(cm => {
            cm.mesh.scale.set(1, cableLength, 1);
            cm.mesh.position.set(cm.offset[0], cableLength * 0.5, cm.offset[2]);
          });
        }
      }

      craneIdx++;
    }
  }

  getCraneByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('crane_')) {
        const id = curr.name.replace('crane_', '');
        const obj = this.cranes.get(id);
        return obj ? obj.data : null;
      }
      curr = curr.parent;
    }
    return null;
  }

  dispose() {
    this.scene.remove(this.group);
    if (this.trolleyGeom) this.trolleyGeom.dispose();
    if (this.spreaderGeom) this.spreaderGeom.dispose();
    if (this.cableGeom) this.cableGeom.dispose();
    if (this.spreaderContGeom) this.spreaderContGeom.dispose();
    if (this.craneIdleMat) this.craneIdleMat.dispose();
    if (this.craneActiveMat) this.craneActiveMat.dispose();
    if (this.craneOfflineMat) this.craneOfflineMat.dispose();
    for (const cObj of this.cranes.values()) {
      if (cObj.statusSprite && cObj.statusSprite.material) {
        if (cObj.statusSprite.material.map) cObj.statusSprite.material.map.dispose();
        cObj.statusSprite.material.dispose();
      }
      if (cObj.spreaderContainer && cObj.spreaderContainer.material) {
        cObj.spreaderContainer.material.dispose();
      }
    }
    this.cranes.clear();
    if (this.exportLoadingBadge && this.exportLoadingBadge.parentNode) {
      this.exportLoadingBadge.parentNode.removeChild(this.exportLoadingBadge);
    }
  }
}
