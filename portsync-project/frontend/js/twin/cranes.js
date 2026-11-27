/**
 * cranes.js - Ship-to-Shore (STS) Quay Cranes with Dynamic Berth Placement
 * Uses modelLibrary.getQuayCrane() with procedural fallback.
 * Animates only while an active ship is docked at that berth, and shuts off visually when offline.
 */

import { modelLibrary } from './modelLibrary.js';

export class CraneFleet {
  constructor(scene, assets, app) {
    this.scene = scene;
    this.assets = assets;
    this.app = app;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.berthSpacing = 85;

    this.group = new this.THREE.Group();
    this.group.name = 'quay_cranes';
    this.scene.add(this.group);

    this.cranes = new Map(); // id -> craneObject
    this.dockedShipMap = new Map(); // berthId -> boolean
    this.extraCranesOffline = 0;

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
      // Create kinematic boom pivot / trolley for animation
      boomPivot = new THREE.Group();
      boomPivot.position.set(0, 24, 8);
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

    // Spreader-mounted Container for mid-transfer attachment (Requirement 4)
    let spreaderContainer = null;
    if (spreaderGroup) {
      const spGeom = new THREE.BoxGeometry(6.06, 2.59, 2.44);
      spreaderContainer = new THREE.Mesh(spGeom, new THREE.MeshLambertMaterial({ color: 0x134e4a }));
      spreaderContainer.position.set(0, -1.9, 0);
      spreaderContainer.castShadow = true;
      spreaderContainer.visible = false;
      spreaderGroup.add(spreaderContainer);
    }

    // Position dynamically aligned with berth center along quay
    const berthX = (index + 0.5) * this.berthSpacing;
    craneGroup.position.set(berthX, 0, 10);

    return {
      id: craneData.id,
      index,
      group: craneGroup,
      boomPivot,
      trolleyGroup,
      spreaderGroup,
      cableMeshes,
      spreaderContainer,
      beacon,
      data: craneData,
      cycleTime: 0,
      cycleDuration: 7.0
    };
  }

  async updateCranes(cranesData, berthsData, shipsData) {
    // Map active docked ships per berth
    this.dockedShipMap.clear();
    (shipsData || []).forEach(s => {
      if (s.status === 'Docked' && (s.berth_id || s.berth)) {
        this.dockedShipMap.set(s.berth_id || s.berth, true);
      }
    });

    // Check Extra Cranes Offline slider (from global SC.cd if set)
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

      // Position along rail by berth index
      const targetX = (i + 0.5) * (this.berthSpacing || 80);
      cObj.group.position.x = targetX;
    }

    // Prune removed cranes 1:1
    for (const [id, cObj] of this.cranes.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(cObj.group);
        this.cranes.delete(id);
      }
    }
  }

  update(dt, timeSec, vehiclesFleet) {
    let craneIdx = 0;
    for (const cObj of this.cranes.values()) {
      const isExtraOffline = craneIdx < this.extraCranesOffline;
      const isMaint = (cObj.data.status === 'Maintenance') || isExtraOffline;
      const berthId = `B${(craneIdx % 4) + 1}`;
      const hasActiveShip = this.dockedShipMap.get(berthId) || false;

      // Check if a truck assigned to this berth/crane is at the quay transfer stop
      let truckAtQuayStop = false;
      const fleet = vehiclesFleet || (this.app && this.app.vehicles);
      if (fleet && fleet.trucks) {
        const berthX = (craneIdx + 0.5) * this.berthSpacing;
        for (const tObj of fleet.trucks.values()) {
          if (tObj && tObj.group) {
            const p = tObj.group.position;
            const dist = Math.hypot(p.x - berthX, p.z - 6.0);
            if (dist < 12.0 && (tObj.data.status === 'Loading' || tObj.state === 'loaded' || tObj.state === 'delivering' || tObj.state === 'allocated')) {
              truckAtQuayStop = true;
              break;
            }
          }
        }
      }

      if (isMaint) {
        // Breakdown / Maintenance status: red beacon, boom raised up at 45 deg, ZERO animation
        if (cObj.boomPivot) cObj.boomPivot.rotation.x = -Math.PI / 4.2;
        cObj.beacon.material = this.maintBeaconMat;
        cObj.beacon.visible = (Math.sin(timeSec * 8) > 0);
        cObj.cycleTime = 0; // Freeze animation
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
      } else if (!hasActiveShip || cObj.data.status === 'Idle' || !truckAtQuayStop) {
        // Idle status (or no truck arrived at crane): boom parked at slight rest angle, steady cyan beacon, ZERO animation, NO container in air
        if (cObj.boomPivot) cObj.boomPivot.rotation.x = -Math.PI / 8;
        cObj.beacon.material = this.idleBeaconMat;
        cObj.beacon.visible = true;
        cObj.cycleTime = 0; // Freeze animation
        if (cObj.spreaderContainer) cObj.spreaderContainer.visible = false;
        if (cObj.trolleyGroup) cObj.trolleyGroup.position.z = 6;
        if (cObj.spreaderGroup) cObj.spreaderGroup.position.y = -7;
      } else {
        // Active transfer chain: animate lift -> travel -> lower cycle
        if (cObj.boomPivot) cObj.boomPivot.rotation.x = 0;
        cObj.beacon.material = this.activeBeaconMat;
        cObj.beacon.visible = true;

        cObj.cycleTime = (cObj.cycleTime + dt) % cObj.cycleDuration;
        const phase = cObj.cycleTime / cObj.cycleDuration;

        let trolleyZ = 18;
        let spreaderY = -8;

        if (phase < 0.3) {
          trolleyZ = 8 + (phase / 0.3) * 24;
          spreaderY = -8;
        } else if (phase < 0.45) {
          trolleyZ = 32;
          spreaderY = -8 - ((phase - 0.3) / 0.15) * 10;
        } else if (phase < 0.55) {
          trolleyZ = 32;
          spreaderY = -18 + ((phase - 0.45) / 0.1) * 11;
        } else if (phase < 0.8) {
          trolleyZ = 32 - ((phase - 0.55) / 0.25) * 26;
          spreaderY = -7;
        } else {
          trolleyZ = 6;
          spreaderY = -7 - ((phase - 0.8) / 0.2) * 14;
        }

        if (cObj.trolleyGroup) cObj.trolleyGroup.position.z = trolleyZ;
        if (cObj.spreaderGroup) cObj.spreaderGroup.position.y = spreaderY;

        // Container attached to spreader during hoist & travel phase
        if (cObj.spreaderContainer) {
          cObj.spreaderContainer.visible = (phase >= 0.15 && phase <= 0.85);
        }

        const cableLength = Math.max(1, -spreaderY);
        cObj.cableMeshes.forEach(cm => {
          cm.mesh.scale.set(1, cableLength, 1);
          cm.mesh.position.set(cm.offset[0], cableLength * 0.5, cm.offset[2]);
        });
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
  }
}
