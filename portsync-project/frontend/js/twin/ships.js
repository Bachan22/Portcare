/**
 * ships.js - Believable Container Vessels with Dynamic Berth Placement
 * Places ship alongside assigned berth on seaward side of quay edge (Z = 29.5, Y = -0.2).
 * Correct scale relative to quay slab and STS crane; length parallel to quay face (X axis).
 * Handles key variations (name, id, ship_id, berth, berth_id) and hides vessels from vacant berths.
 */

import { modelLibrary } from './modelLibrary.js';

export class ShipFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.berthSpacing = 80;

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
    this.wakeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
  }

  async createShipMesh(shipData) {
    const THREE = this.THREE;
    const shipGroup = new THREE.Group();
    shipGroup.name = `vessel_${shipData.id}`;

    // 1. Try separated Ship GLB from modelLibrary (normalized to [75, 16, 18] parallel to quay)
    const glbShip = await modelLibrary.getShip();
    if (glbShip) {
      glbShip.traverse(child => {
        if (child.isMesh) {
          child.visible = true;
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      shipGroup.add(glbShip);
    } else {
      // Procedural lofted container vessel fallback (length 75m along X, beam 18m along Z)
      const length = 75;
      const beam = 18;
      const depth = 9;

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

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11, 12, beam * 0.75), this.superstructureMat);
      bridge.position.set(-length * 0.35, depth * 0.5 + 6, 0);
      bridge.castShadow = true;
      shipGroup.add(bridge);

      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 7, 8), this.funnelMat);
      funnel.position.set(-length * 0.35 - 7, depth * 0.5 + 7, 0);
      shipGroup.add(funnel);
    }

    // Dynamic Vessel Nameplate (both sides of hull)
    const vesselName = shipData.name || shipData.ship_name || shipData.id || 'MV Cargo';
    const nameTex = this.assets.createShipNameTexture(vesselName);
    const nameGeom = new THREE.PlaneGeometry(10, 2.5);
    const nameMat = new THREE.MeshBasicMaterial({ map: nameTex, transparent: true });

    const portName = new THREE.Mesh(nameGeom, nameMat);
    portName.position.set(18, 3.2, 9.2);
    shipGroup.add(portName);

    const stbdName = new THREE.Mesh(nameGeom, nameMat);
    stbdName.rotation.y = Math.PI;
    stbdName.position.set(18, 3.2, -9.2);
    shipGroup.add(stbdName);

    // Wake mesh for moving vessel
    const wakeGeom = new THREE.PlaneGeometry(80, 26);
    wakeGeom.rotateX(-Math.PI / 2);
    const wake = new THREE.Mesh(wakeGeom, this.wakeMat);
    wake.position.set(-40, -0.4, 0);
    wake.visible = false;
    shipGroup.add(wake);

    // Measure actual bounding box and half-beam of hull (exclude wake)
    const bBox = new THREE.Box3();
    shipGroup.children.forEach(child => {
      if (child !== wake) {
        bBox.expandByObject(child);
      }
    });
    const halfBeam = Math.max(Math.abs(bBox.min.z), Math.abs(bBox.max.z));
    const effectiveHalfBeam = (halfBeam > 0 && halfBeam < 12) ? halfBeam : (glbShip ? 8.3 : 9.0);
    shipData.halfBeam = effectiveHalfBeam;

    return {
      id: shipData.id,
      name: vesselName,
      group: shipGroup,
      data: shipData,
      wake,
      currentPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      docked: false,
      bobOffset: Math.random() * Math.PI * 2,
      halfBeam: effectiveHalfBeam
    };
  }

  async updateFleet(shipsData, berthsData) {
    const activeIds = new Set();
    const ships = Array.isArray(shipsData) ? [...shipsData] : [];

    // 1. Cross-reference with live berths to guarantee docked vessels show up
    if (berthsData && Array.isArray(berthsData)) {
      berthsData.forEach((b, i) => {
        const isOccupied = (b.status === 'Occupied');
        const shipName = b.ship && b.ship !== '-' ? b.ship : (b.ship_id && b.ship_id !== '-' ? b.ship_id : null);

        if (isOccupied && shipName) {
          let found = ships.find(s => s.name === shipName || s.id === shipName || s.ship_name === shipName || s.ship_id === shipName);
          if (!found) {
            found = {
              id: b.ship_id || `SHP-${i + 1}`,
              name: shipName,
              status: 'Docked',
              berth_id: b.id
            };
            ships.push(found);
          } else {
            found.status = 'Docked';
            found.berth_id = b.id;
          }
        }
      });
    }

    // 2. Filter to active ships and update positions
    for (const s of ships) {
      const shipId = s.id || s.ship_id || s.name;
      if (!shipId) continue;

      // Handle key aliases
      s.id = shipId;
      s.name = s.name || s.ship_name || shipId;
      s.berth_id = s.berth_id || s.berth || null;

      // If marked docked, check that its assigned berth is actually occupied
      if (s.status === 'Docked') {
        if (berthsData && Array.isArray(berthsData)) {
          const b = berthsData.find(b => b.id === s.berth_id);
          if (b && b.status !== 'Occupied') {
            continue; // Berth not occupied - do not show docked ship
          }
        }
      }

      activeIds.add(shipId);

      let shipObj = this.ships.get(shipId);
      if (!shipObj) {
        shipObj = await this.createShipMesh(s);
        this.group.add(shipObj.group);
        this.ships.set(shipId, shipObj);

        const initial = this.calculateShipTargetPos(s);
        shipObj.group.position.copy(initial);
        shipObj.currentPos.copy(initial);
        shipObj.targetPos.copy(initial);
      }

      shipObj.data = s;
      shipObj.targetPos = this.calculateShipTargetPos(s);
      shipObj.docked = (s.status === 'Docked');
    }

    // 3. Remove departed ships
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

    if (status === 'Docked') {
      const berthId = s.berth_id || s.berth || 'B1';
      const bIdx = Math.max(0, parseInt(String(berthId).replace(/\D/g, '') || '1', 10) - 1);
      // Center of berth slab i along X
      const bx = (bIdx + 0.5) * this.berthSpacing;
      // Dynamic seaward Z placement with realistic fender gap:
      // Quay edge is at Z = 20.0; ship center Z = quayEdge + shipHalfBeam + fenderMargin
      const shipObj = this.ships.get(s.id || s.ship_id || s.name);
      let halfBeam = 8.3;
      if (shipObj && shipObj.halfBeam) {
        halfBeam = shipObj.halfBeam;
      } else if (s.halfBeam) {
        halfBeam = s.halfBeam;
      }
      const fenderMargin = 1.2; // 1.2m fender clearance from quay wall face (no overlap)
      const targetZ = 20.0 + halfBeam + fenderMargin;
      return new THREE.Vector3(bx, -0.2, targetZ);
    } else if (status === 'Waiting approval') {
      const hash = Math.abs(this.hashCode(s.name || s.id));
      const ax = 70 + (hash % 160);
      const az = 170 + ((hash >> 4) % 60);
      return new THREE.Vector3(ax, -0.2, az);
    } else if (status === 'Approaching') {
      const eta = Math.max(1, s.eta_min || s.eta || 10);
      const dist = Math.min(260, eta * 22);
      return new THREE.Vector3(260 + dist, -0.2, 220);
    } else {
      return new THREE.Vector3(-160, -0.2, 240);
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
          // Docked parallel to quay edge (heading 0)
          shipObj.group.rotation.set(0, 0, 0);
        }
      }

      if (shipObj.docked) {
        // Subtle harbour water bobbing while tied to berth
        pos.y = -0.2 + Math.sin(timeSec * 1.5 + shipObj.bobOffset) * 0.12;
        shipObj.group.rotation.z = Math.sin(timeSec * 1.2 + shipObj.bobOffset) * 0.008;
      } else {
        // Offshore open sea pitch and roll
        pos.y = -0.2 + Math.sin(timeSec * 1.6 + shipObj.bobOffset) * 0.45;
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

  /**
   * Get world-space deck bounding box for a given vessel.
   * Vessel cargo hold spans X: [-18.0, +22.0], Z: [-4.8, +4.8], Y: [deckTop, deckTop + 14]
   */
  getDeckBoundingBox(shipObj) {
    const THREE = this.THREE;
    const center = shipObj && shipObj.group ? shipObj.group.position : (shipObj.currentPos || new THREE.Vector3());
    return new THREE.Box3(
      new THREE.Vector3(center.x - 18.0, center.y + 3.4, center.z - 4.8),
      new THREE.Vector3(center.x + 22.0, center.y + 16.0, center.z + 4.8)
    );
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
    this.ships.forEach(s => {
      s.group.traverse(c => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          if (Array.isArray(c.material)) c.material.forEach(m => m.dispose());
          else c.material.dispose();
        }
      });
    });
    this.ships.clear();
  }
}
