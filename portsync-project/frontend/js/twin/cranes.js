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
    this.exportLoadingBadge = null;

    // Reusable math vectors to guarantee zero heap allocation in frame loop
    this.tempVec = new this.THREE.Vector3();
    this.tempVec2 = new this.THREE.Vector3();
    this.slotWorldPos = new this.THREE.Vector3();

    // Boom physical limits in world coordinates (crane group at Z = 10m)
    // GLB QuayCrane bounding box spans [-23.86m, +23.86m] relative to group center
    this.BOOM_BACK_REACH_WORLD_Z = -13.0; // Reach over truck road (Z = 6m)
    this.BOOM_TIP_WORLD_Z = 33.5;         // Seaward boom tip over ship cargo hold

    this.initCraneMaterials();
  }

  initCraneMaterials() {
    const THREE = this.THREE;
    this.craneSteelMat = new THREE.MeshLambertMaterial({ color: 0x1f7a8c });
    this.craneLegMat = new THREE.MeshLambertMaterial({ color: 0x274c5e });
    this.craneMaintSteelMat = new THREE.MeshLambertMaterial({ color: 0xc8412f });
    this.spreaderMat = new THREE.MeshLambertMaterial({ color: 0xf39c12 });
    this.cableMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    this.activeBeaconMat = new THREE.MeshBasicMaterial({ color: 0x00e5a3 });
    this.idleBeaconMat = new THREE.MeshBasicMaterial({ color: 0x2bd4e8 });
    this.maintBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  }

  async createCraneMesh(craneData, index) {
    const THREE = this.THREE;
    const craneGroup = new THREE.Group();
    craneGroup.name = `crane_${craneData.id}`;

    let boomPivot = null;
    let trolleyGroup = null;
    let spreaderGroup = null;
    let cableMeshes = [];

    // 1. Try separated QuayCrane GLB from modelLibrary
    const glbCrane = await modelLibrary.getQuayCrane();
    if (glbCrane) {
      craneGroup.add(glbCrane);
      // Kinematic boom pivot / trolley for world-space animation
      boomPivot = new THREE.Group();
      boomPivot.position.set(0, 24, 8); // Y = 24m, Z = 8m (world Y = 24m, world Z = 18m)
      craneGroup.add(boomPivot);

      trolleyGroup = new THREE.Group();
      boomPivot.add(trolleyGroup);

      spreaderGroup = new THREE.Group();
      const spreader = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 2.6), this.spreaderMat);
      spreaderGroup.add(spreader);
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
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(4, 1.8, 4), this.craneSteelMat);
      trolleyGroup.add(trolley);

      spreaderGroup = new THREE.Group();
      const spreader = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 2.6), this.spreaderMat);
      spreaderGroup.add(spreader);

      const cableGeom = new THREE.CylinderGeometry(0.04, 0.04, 1, 4);
      const cablePositions = [[-2.8, 0, -1], [2.8, 0, -1], [-2.8, 0, 1], [2.8, 0, 1]];
      cablePositions.forEach(cp => {
        const cMesh = new THREE.Mesh(cableGeom, this.cableMat);
        spreaderGroup.add(cMesh);
        cableMeshes.push({ mesh: cMesh, offset: cp });
      });

      trolleyGroup.add(spreaderGroup);
      boomPivot.add(trolleyGroup);
      craneGroup.add(boomPivot);
    }

    // Status Indicator Beacon
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), this.activeBeaconMat);
    beacon.position.set(0, 36, 4);
    craneGroup.add(beacon);

    // Spreader-mounted Container (strictly hidden while idle; shown ONLY during active transfer)
    let spreaderContainer = null;
    if (spreaderGroup) {
      const spGeom = new THREE.BoxGeometry(6.06, 2.59, 2.44);
      spreaderContainer = new THREE.Mesh(spGeom, new THREE.MeshLambertMaterial({ color: 0x134e4a }));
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
      spreaderGroup,
      cableMeshes,
      spreaderContainer,
      beacon,
      data: craneData,
      // State Machine Properties
      state: 'IDLE',
      stateTimer: 0,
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
    const berthIdx = layout.berthIndexById(event.berthId);
    let assignedCrane = null;

    for (const cObj of this.cranes.values()) {
      if (cObj.berthId === event.berthId || cObj.berthIndex === berthIdx) {
        assignedCrane = cObj;
        break;
      }
    }

    if (assignedCrane) {
      assignedCrane.eventQueue.push(event);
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

  /**
   * Frame update loop: drives gantry, trolley, and hoist in world coordinates.
   */
  update(dt, timeSec, vehiclesFleet) {
    let craneIdx = 0;

    for (const cObj of this.cranes.values()) {
      const isExtraOffline = craneIdx < this.extraCranesOffline;
      const isMaint = (cObj.data.status === 'Maintenance') || isExtraOffline;
      const berthCenterX = layout.berthCenterX(cObj.berthIndex);
      const minRailX = layout.berthMinX(cObj.berthIndex) + 12.0;
      const maxRailX = layout.berthMaxX(cObj.berthIndex) - 12.0;

      const fleet = vehiclesFleet || (this.app && this.app.vehicles);
      const dockedShip = this.getDockedShipForBerth(cObj.berthId, cObj.berthIndex);
      const hasShip = cObj.hasActiveShip && (dockedShip !== null);

      if (isMaint) {
        // Maintenance status: red beacon, boom raised up 45 deg, ZERO animation; transfer waits
        if (cObj.activeTransfer) {
          cObj.eventQueue.unshift(cObj.activeTransfer);
          cObj.activeTransfer = null;
        }
        if (cObj.boomPivot) cObj.boomPivot.rotation.x = -Math.PI / 4.2;
        cObj.beacon.material = this.maintBeaconMat;
        cObj.beacon.visible = (Math.sin(timeSec * 8) > 0);
        cObj.state = 'IDLE';
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
        craneIdx++;
        continue;
      }

      if (cObj.boomPivot) cObj.boomPivot.rotation.x = 0;

      // Check if truck is present at the quay stop for this berth
      let truckAtQuayStop = null;
      if (fleet && fleet.trucks) {
        for (const tObj of fleet.trucks.values()) {
          if (tObj && tObj.group) {
            const p = tObj.group.position;
            const dist = Math.hypot(p.x - berthCenterX, p.z - QUAY_ROAD_Z);
            if (dist < 10.0 && (tObj.data.status === 'Loading' || tObj.state === 'loaded' || tObj.stopTimer > 0)) {
              truckAtQuayStop = tObj;
              break;
            }
          }
        }
      }

      // STATE MACHINE EXECUTION
      if (cObj.state === 'IDLE') {
        cObj.beacon.material = this.idleBeaconMat;
        cObj.beacon.visible = true;
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;

        // Rest position: gantry centered, trolley at quay road Z = 6, spreader hoisted
        cObj.currentGantryX += (berthCenterX - cObj.currentGantryX) * Math.min(1.0, dt * 2.0);
        cObj.currentTrolleyWorldZ += (QUAY_ROAD_Z - cObj.currentTrolleyWorldZ) * Math.min(1.0, dt * 2.5);
        cObj.currentSpreaderWorldY += (20.0 - cObj.currentSpreaderWorldY) * Math.min(1.0, dt * 2.0);

        // Check for queued transfer event
        if (hasShip && cObj.eventQueue.length > 0) {
          const nextEvent = cObj.eventQueue[0];
          // For discharge: initiate transfer if truck is arrived or apron drop
          cObj.activeTransfer = cObj.eventQueue.shift();
          if (cObj.activeTransfer.type === 'LOAD' && !cObj.activeTransfer.truckDispatched && fleet && fleet.dispatchExportTruck) {
            cObj.activeTransfer.truckDispatched = true;
            fleet.dispatchExportTruck(
              cObj.activeTransfer.truckId,
              cObj.berthId,
              cObj.activeTransfer.containerId,
              cObj.activeTransfer.containerData
            );
          }
          cObj.state = 'MOVE_TO_PICKUP';
          cObj.stateTimer = 0;
        }
      } else {
        // ACTIVE TRANSFER IN PROGRESS
        cObj.beacon.material = this.activeBeaconMat;
        cObj.beacon.visible = true;
        const transfer = cObj.activeTransfer;

        if (!transfer || !hasShip) {
          // If event cancelled or ship departed, return cleanly to idle
          cObj.state = 'IDLE';
          if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
          craneIdx++;
          continue;
        }

        // Tallest stack safe travel height: 3m above ship stack
        const shipY = dockedShip.group ? dockedShip.group.position.y : -0.2;
        const travelHeight = Math.max(20.0, shipY + 16.6 + 3.0);

        // Compute live pickup and drop target world coordinates
        let targetX = berthCenterX;
        let targetY = travelHeight;
        let targetZ = QUAY_ROAD_Z;

        if (transfer.type === 'DISCHARGE') {
          // Pickup: ship slot. Drop: truck bed at quay road (Z = 6m)
          this.computeSlotWorldPosition(dockedShip, transfer.slotIndex, this.slotWorldPos);

          if (cObj.state === 'MOVE_TO_PICKUP') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = travelHeight;

            const dx = Math.abs(cObj.currentGantryX - targetX);
            const dz = Math.abs(cObj.currentTrolleyWorldZ - targetZ);
            if (dx < 0.25 && dz < 0.25) {
              cObj.state = 'LOWER';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'LOWER') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = this.slotWorldPos.y + 1.30; // Spreader flush with container top

            if (Math.abs(cObj.currentSpreaderWorldY - targetY) < 0.20) {
              cObj.state = 'GRAB';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'GRAB') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = this.slotWorldPos.y + 1.30;
            cObj.stateTimer += dt;

            if (cObj.stateTimer >= 0.35) {
              // Twistlocks engaged: hide container at ship source, attach to spreader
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
              cObj.state = 'HOIST';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'HOIST') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = travelHeight;

            if (Math.abs(cObj.currentSpreaderWorldY - travelHeight) < 0.25) {
              cObj.state = 'TRAVERSE';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'TRAVERSE') {
            // Traverse to truck bed or apron drop location
            targetX = truckAtQuayStop ? truckAtQuayStop.group.position.x : berthCenterX;
            targetZ = QUAY_ROAD_Z; // Exactly Z = 6m over truck road
            targetY = travelHeight;

            const dx = Math.abs(cObj.currentGantryX - targetX);
            const dz = Math.abs(cObj.currentTrolleyWorldZ - targetZ);
            if (dx < 0.25 && dz < 0.25) {
              cObj.state = 'LOWER_DROP';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'LOWER_DROP') {
            targetX = truckAtQuayStop ? truckAtQuayStop.group.position.x : berthCenterX;
            targetZ = QUAY_ROAD_Z;
            targetY = 3.2; // Spreader elevation landing container on truck bed

            if (Math.abs(cObj.currentSpreaderWorldY - targetY) < 0.20) {
              cObj.state = 'RELEASE';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'RELEASE') {
            targetX = truckAtQuayStop ? truckAtQuayStop.group.position.x : berthCenterX;
            targetZ = QUAY_ROAD_Z;
            targetY = 3.2;
            cObj.stateTimer += dt;

            if (cObj.stateTimer >= 0.35) {
              // Twistlocks released: container lands on truck bed / apron
              if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
              if (this.app && this.app.containers) {
                this.app.containers.setContainerCarried(transfer.containerId, false);
              }
              if (truckAtQuayStop && truckAtQuayStop.bedContainer) {
                truckAtQuayStop.bedContainer.visible = true;
              }
              cObj.state = 'HOIST_EMPTY';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'HOIST_EMPTY') {
            targetX = berthCenterX;
            targetZ = QUAY_ROAD_Z;
            targetY = 20.0;

            if (Math.abs(cObj.currentSpreaderWorldY - 20.0) < 0.3) {
              cObj.state = 'IDLE';
              cObj.activeTransfer = null;
            }
          }
        } else if (transfer.type === 'LOAD') {
          // Export LOAD: Pickup = container on assigned truck bed at quay stop; Drop = ship slot
          const exportTruck = (fleet && fleet.getExportTruckAtQuayStop)
            ? fleet.getExportTruckAtQuayStop(cObj.berthId, transfer.containerId)
            : truckAtQuayStop;
          const pickupX = exportTruck ? exportTruck.group.position.x : berthCenterX;
          const pickupZ = exportTruck ? exportTruck.group.position.z : QUAY_ROAD_Z;

          this.computeSlotWorldPosition(dockedShip, transfer.slotIndex, this.slotWorldPos);

          if (cObj.state === 'MOVE_TO_PICKUP') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = travelHeight;

            const dx = Math.abs(cObj.currentGantryX - targetX);
            const dz = Math.abs(cObj.currentTrolleyWorldZ - targetZ);
            if (dx < 0.25 && dz < 0.25 && exportTruck) {
              cObj.state = 'LOWER';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'LOWER') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = 3.2;

            if (Math.abs(cObj.currentSpreaderWorldY - targetY) < 0.20) {
              cObj.state = 'GRAB';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'GRAB') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = 3.2;
            cObj.stateTimer += dt;

            if (cObj.stateTimer >= 0.35) {
              if (fleet && fleet.onExportTruckGrabbed && exportTruck) {
                fleet.onExportTruckGrabbed(exportTruck);
              } else if (exportTruck && exportTruck.bedContainer) {
                exportTruck.bedContainer.visible = false;
              }
              if (cObj.spreaderContainer) {
                cObj.spreaderContainer.visible = true;
                if (this.app && this.app.containers) {
                  const col = this.app.containers.getContainerColor(transfer.containerData || { stage: 0 });
                  cObj.spreaderContainer.material.color.copy(col);
                }
              }
              cObj.state = 'HOIST';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'HOIST') {
            targetX = pickupX;
            targetZ = pickupZ;
            targetY = travelHeight;

            if (Math.abs(cObj.currentSpreaderWorldY - travelHeight) < 0.25) {
              cObj.state = 'TRAVERSE';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'TRAVERSE') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = travelHeight;

            const dx = Math.abs(cObj.currentGantryX - targetX);
            const dz = Math.abs(cObj.currentTrolleyWorldZ - targetZ);
            if (dx < 0.25 && dz < 0.25) {
              cObj.state = 'LOWER_DROP';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'LOWER_DROP') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = this.slotWorldPos.y + 1.30;

            if (Math.abs(cObj.currentSpreaderWorldY - targetY) < 0.20) {
              cObj.state = 'RELEASE';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'RELEASE') {
            targetX = this.slotWorldPos.x;
            targetZ = this.slotWorldPos.z;
            targetY = this.slotWorldPos.y + 1.30;
            cObj.stateTimer += dt;

            if (cObj.stateTimer >= 0.35) {
              if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
              this.queuedExportIds.delete(transfer.containerId);
              if (this.app && this.app.containers) {
                this.app.containers.completeExportLoad(transfer.containerId);
              }
              cObj.state = 'HOIST_EMPTY';
              cObj.stateTimer = 0;
            }
          } else if (cObj.state === 'HOIST_EMPTY') {
            targetX = berthCenterX;
            targetZ = QUAY_ROAD_Z;
            targetY = 20.0;

            if (Math.abs(cObj.currentSpreaderWorldY - 20.0) < 0.3) {
              cObj.state = 'IDLE';
              cObj.activeTransfer = null;
            }
          }
        }

        // Clamp gantry X travel to berth's rail segment
        targetX = Math.max(minRailX, Math.min(maxRailX, targetX));
        // Clamp trolley Z to physical boom limits (never beyond boom tip)
        targetZ = Math.max(this.BOOM_BACK_REACH_WORLD_Z, Math.min(this.BOOM_TIP_WORLD_Z, targetZ));

        // Smooth physical motion interpolation (scales with 1x/2x/4x via dt)
        cObj.currentGantryX += (targetX - cObj.currentGantryX) * Math.min(1.0, dt * 3.5);
        cObj.currentTrolleyWorldZ += (targetZ - cObj.currentTrolleyWorldZ) * Math.min(1.0, dt * 4.0);
        cObj.currentSpreaderWorldY += (targetY - cObj.currentSpreaderWorldY) * Math.min(1.0, dt * 4.0);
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
    if (this.exportLoadingBadge && this.exportLoadingBadge.parentNode) {
      this.exportLoadingBadge.parentNode.removeChild(this.exportLoadingBadge);
    }
  }
}
