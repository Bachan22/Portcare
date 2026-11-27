/**
 * ships.js - Believable Container Vessels with GLB & Procedural Support
 * Docked vessels position dynamically by assigned berth index with zero hardcoded coordinates.
 */

import { modelLibrary } from './modelLibrary.js';

export class ShipFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;
    this.berthSpacing = 85;

    this.group = new this.THREE.Group();
    this.group.name = 'ship_fleet';
    this.scene.add(this.group);

    this.ships = new Map(); // id -> shipObject
    this.initHullMaterials();
  }

  initHullMaterials() {
    const THREE = this.THREE;
    this.hullTopMat = new THREE.MeshLambertMaterial({ color: 0x1a2634 });
    this.hullBottomMat = new THREE.MeshLambertMaterial({ color: 0x992211 });
    this.bootTopMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.superstructureMat = new THREE.MeshLambertMaterial({ color: 0xedf2f7 });
    this.funnelMat = new THREE.MeshLambertMaterial({ color: 0x1f7a8c });
    this.navPortMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    this.navStbdMat = new THREE.MeshBasicMaterial({ color: 0x22ff44 });
    this.wakeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
  }

  async createShipMesh(shipData) {
    const THREE = this.THREE;
    const shipGroup = new THREE.Group();
    shipGroup.name = `vessel_${shipData.id}`;

    // 1. Try separated Ship GLB from modelLibrary
    const glbShip = await modelLibrary.getShip();
    if (glbShip) {
      shipGroup.add(glbShip);
    } else {
      // Procedural lofted container vessel fallback
      const cCount = Math.max(4, shipData.container_count || 6);
      const length = 56 + Math.min(30, cCount * 2.2);
      const beam = 16.5;
      const depth = 8.5;

      const hullUpper = new THREE.Mesh(new THREE.BoxGeometry(length, depth * 0.5, beam), this.hullTopMat);
      hullUpper.position.set(0, depth * 0.25, 0);
      hullUpper.castShadow = true;
      shipGroup.add(hullUpper);

      const hullLower = new THREE.Mesh(new THREE.BoxGeometry(length * 0.94, depth * 0.5, beam * 0.9), this.hullBottomMat);
      hullLower.position.set(0, -depth * 0.25, 0);
      shipGroup.add(hullLower);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 10), this.hullBottomMat);
      bulb.scale.set(1.8, 1, 1);
      bulb.position.set(length * 0.48, -depth * 0.35, 0);
      shipGroup.add(bulb);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(length + 0.1, 0.4, beam + 0.1), this.bootTopMat);
      shipGroup.add(boot);

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(10, 11, beam * 0.75), this.superstructureMat);
      bridge.position.set(-length * 0.36, depth * 0.5 + 5.5, 0);
      bridge.castShadow = true;
      shipGroup.add(bridge);

      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 6.5, 8), this.funnelMat);
      funnel.position.set(-length * 0.36 - 7, depth * 0.5 + 6.5, 0);
      shipGroup.add(funnel);
    }

    // Dynamic Vessel Nameplate
    const nameTex = this.assets.createShipNameTexture(shipData.name);
    const nameGeom = new THREE.PlaneGeometry(8, 2);
    const nameMat = new THREE.MeshBasicMaterial({ map: nameTex, transparent: true });

    const portName = new THREE.Mesh(nameGeom, nameMat);
    portName.position.set(18, 2.8, 8.5);
    shipGroup.add(portName);

    const stbdName = new THREE.Mesh(nameGeom, nameMat);
    stbdName.rotation.y = Math.PI;
    stbdName.position.set(18, 2.8, -8.5);
    shipGroup.add(stbdName);

    // Wake mesh for moving vessel
    const wakeGeom = new THREE.PlaneGeometry(80, 26);
    wakeGeom.rotateX(-Math.PI / 2);
    const wake = new THREE.Mesh(wakeGeom, this.wakeMat);
    wake.position.set(-35, -0.4, 0);
    wake.visible = false;
    shipGroup.add(wake);

    return {
      id: shipData.id,
      name: shipData.name,
      group: shipGroup,
      data: shipData,
      wake,
      currentPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      docked: false,
      bobOffset: Math.random() * Math.PI * 2
    };
  }

  async updateFleet(shipsData) {
    const activeIds = new Set();

    for (const s of (shipsData || [])) {
      activeIds.add(s.id);

      let shipObj = this.ships.get(s.id);
      if (!shipObj) {
        shipObj = await this.createShipMesh(s);
        this.group.add(shipObj.group);
        this.ships.set(s.id, shipObj);

        const initial = this.calculateShipTargetPos(s);
        shipObj.group.position.copy(initial);
        shipObj.currentPos.copy(initial);
        shipObj.targetPos.copy(initial);
      }

      shipObj.data = s;
      shipObj.targetPos = this.calculateShipTargetPos(s);
      shipObj.docked = (s.status === 'Docked');
    }

    // Remove departed ships
    for (const [id, shipObj] of this.ships.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(shipObj.group);
        this.ships.delete(id);
      }
    }
  }

  calculateShipTargetPos(s) {
    const THREE = this.THREE;
    const status = s.status;

    if (status === 'Docked' && s.berth_id) {
      // Positioned dynamically by assigned berth index
      const bIdx = parseInt(s.berth_id.replace(/\D/g, '') || '1', 10) - 1;
      const bx = bIdx * this.berthSpacing;
      return new THREE.Vector3(bx, 0, 31);
    } else if (status === 'Waiting approval') {
      const hash = Math.abs(this.hashCode(s.name));
      const ax = 70 + (hash % 160);
      const az = 160 + ((hash >> 4) % 60);
      return new THREE.Vector3(ax, 0, az);
    } else if (status === 'Approaching') {
      const eta = Math.max(1, s.eta_min || s.eta || 10);
      const dist = Math.min(280, eta * 25);
      return new THREE.Vector3(300 + dist, 0, 240);
    } else {
      return new THREE.Vector3(-180, 0, 250);
    }
  }

  update(dt, timeSec) {
    for (const shipObj of this.ships.values()) {
      const pos = shipObj.group.position;
      const tgt = shipObj.targetPos;

      const dist = pos.distanceTo(tgt);
      if (dist > 0.5) {
        pos.lerp(tgt, Math.min(1, dt * 1.5));
        shipObj.wake.visible = true;

        const dirX = tgt.x - pos.x;
        const dirZ = tgt.z - pos.z;
        if (Math.abs(dirX) > 0.1 || Math.abs(dirZ) > 0.1) {
          const targetAngle = Math.atan2(dirZ, dirX);
          shipObj.group.rotation.y = -targetAngle;
        }
      } else {
        shipObj.wake.visible = false;
        if (shipObj.docked) {
          shipObj.group.rotation.set(0, 0, 0);
        }
      }

      if (shipObj.docked) {
        pos.y = Math.sin(timeSec * 1.5 + shipObj.bobOffset) * 0.12;
        shipObj.group.rotation.z = Math.sin(timeSec * 1.2 + shipObj.bobOffset) * 0.008;
      } else {
        pos.y = Math.sin(timeSec * 1.6 + shipObj.bobOffset) * 0.45;
        shipObj.group.rotation.x = Math.cos(timeSec * 1.1 + shipObj.bobOffset) * 0.02;
        shipObj.group.rotation.z = Math.sin(timeSec * 1.3 + shipObj.bobOffset) * 0.025;
      }
    }
  }

  getShipByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('vessel_')) {
        const id = curr.name.replace('vessel_', '');
        const obj = this.ships.get(id);
        return obj ? obj.data : null;
      }
      curr = curr.parent;
    }
    return null;
  }

  hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return hash;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
