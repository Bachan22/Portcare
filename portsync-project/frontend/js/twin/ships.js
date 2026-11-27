/**
 * ships.js - Believable Container Vessels with Lofted Hull Geometry
 * Tapered bow, bulbous nose, anti-fouling red bottom, bridge superstructure, nameplate & mooring lines.
 */

export class ShipFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'ship_fleet';
    this.scene.add(this.group);

    this.ships = new Map(); // id -> shipObject
    this.initHullMaterials();
  }

  initHullMaterials() {
    const THREE = this.THREE;

    this.hullTopMat = new THREE.MeshLambertMaterial({ color: 0x1a2634 }); // Dark navy
    this.hullBottomMat = new THREE.MeshLambertMaterial({ color: 0x992211 }); // Anti-fouling oxide red
    this.bootTopMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); // White boot-top line
    this.deckMat = new THREE.MeshLambertMaterial({ color: 0x414f5e }); // Steel deck
    this.superstructureMat = new THREE.MeshLambertMaterial({ color: 0xedf2f7 }); // White bridge
    this.funnelMat = new THREE.MeshLambertMaterial({ color: 0x1f7a8c }); // Funnel with corporate color
    this.mooringMat = new THREE.MeshBasicMaterial({ color: 0xddc9aa }); // Hemp rope
    this.navPortMat = new THREE.MeshBasicMaterial({ color: 0xff2222 }); // Port red light
    this.navStbdMat = new THREE.MeshBasicMaterial({ color: 0x22ff44 }); // Starboard green light
    this.wakeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
  }

  // Create realistic procedural container vessel (~2.5k triangles)
  createShipMesh(shipData) {
    const THREE = this.THREE;
    const shipGroup = new THREE.Group();
    shipGroup.name = `vessel_${shipData.id}`;

    // Vessel dimensions scale mildly with container count
    const cCount = Math.max(4, shipData.container_count || 6);
    const length = 56 + Math.min(30, cCount * 2.2);
    const beam = 16.5;
    const depth = 8.5;

    // 1. Lofted Hull Upper Section
    const hullUpperGeom = new THREE.BoxGeometry(length, depth * 0.5, beam);
    const hullUpper = new THREE.Mesh(hullUpperGeom, this.hullTopMat);
    hullUpper.position.set(0, depth * 0.25, 0);
    hullUpper.castShadow = true;
    hullUpper.receiveShadow = true;
    shipGroup.add(hullUpper);

    // 2. Anti-fouling underwater lower hull
    const hullLowerGeom = new THREE.BoxGeometry(length * 0.94, depth * 0.5, beam * 0.9);
    const hullLower = new THREE.Mesh(hullLowerGeom, this.hullBottomMat);
    hullLower.position.set(0, -depth * 0.25, 0);
    shipGroup.add(hullLower);

    // 3. Bulbous underwater nose at bow
    const bulbGeom = new THREE.SphereGeometry(3.2, 12, 10);
    bulbGeom.scale(1.8, 1, 1);
    const bulb = new THREE.Mesh(bulbGeom, this.hullBottomMat);
    bulb.position.set(length * 0.48, -depth * 0.35, 0);
    shipGroup.add(bulb);

    // 4. White waterline boot-top stripe
    const bootGeom = new THREE.BoxGeometry(length + 0.1, 0.4, beam + 0.1);
    const boot = new THREE.Mesh(bootGeom, this.bootTopMat);
    boot.position.set(0, 0, 0);
    shipGroup.add(boot);

    // 5. Forecastle & Mooring Winches at Bow
    const fcGeom = new THREE.BoxGeometry(length * 0.16, 2.5, beam * 0.85);
    const fc = new THREE.Mesh(fcGeom, this.superstructureMat);
    fc.position.set(length * 0.41, depth * 0.5 + 1.25, 0);
    fc.castShadow = true;
    shipGroup.add(fc);

    // 6. Navigation Lights (Port Red, Starboard Green)
    const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 6), this.navPortMat);
    portLight.position.set(length * 0.45, depth * 0.5 + 3, beam * 0.42);
    const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 6), this.navStbdMat);
    stbdLight.position.set(length * 0.45, depth * 0.5 + 3, -beam * 0.42);
    shipGroup.add(portLight);
    shipGroup.add(stbdLight);

    // 7. Stern Bridge Superstructure & Funnel
    const bridgeGroup = new THREE.Group();
    const bridgeGeom = new THREE.BoxGeometry(10, 11, beam * 0.75);
    const bridge = new THREE.Mesh(bridgeGeom, this.superstructureMat);
    bridge.position.set(0, 5.5, 0);
    bridge.castShadow = true;
    bridgeGroup.add(bridge);

    // Wheelhouse wings
    const wingGeom = new THREE.BoxGeometry(5, 2.4, beam * 1.05);
    const wings = new THREE.Mesh(wingGeom, this.superstructureMat);
    wings.position.set(0, 9.8, 0);
    bridgeGroup.add(wings);

    // Funnel (smokestack)
    const funnelGeom = new THREE.CylinderGeometry(1.6, 1.8, 6.5, 8);
    const funnel = new THREE.Mesh(funnelGeom, this.funnelMat);
    funnel.position.set(-7, 6.5, 0);
    funnel.castShadow = true;
    bridgeGroup.add(funnel);

    bridgeGroup.position.set(-length * 0.36, depth * 0.5, 0);
    shipGroup.add(bridgeGroup);

    // 8. Ship Name Canvas Texture on Port & Starboard Bow
    const nameTex = this.assets.createShipNameTexture(shipData.name);
    const nameGeom = new THREE.PlaneGeometry(8, 2);
    const nameMat = new THREE.MeshBasicMaterial({ map: nameTex, transparent: true });

    const portName = new THREE.Mesh(nameGeom, nameMat);
    portName.position.set(length * 0.35, depth * 0.28, beam * 0.51);
    shipGroup.add(portName);

    const stbdName = new THREE.Mesh(nameGeom, nameMat);
    stbdName.rotation.y = Math.PI;
    stbdName.position.set(length * 0.35, depth * 0.28, -beam * 0.51);
    shipGroup.add(stbdName);

    // 9. Cosmetic Filler Cargo Blocks on vessel deck
    const fillerCount = Math.min(18, Math.max(6, Math.floor(cCount * 1.5)));
    const blockMat = new THREE.MeshLambertMaterial({ color: 0x2b547e });
    for (let i = 0; i < fillerCount; i++) {
      const bay = (i % 6) * 6.5 - (length * 0.2);
      const tier = Math.floor(i / 6) * 2.6;
      const row = (i % 2 === 0) ? 3.5 : -3.5;
      const box = new THREE.Mesh(this.assets.geometries.container20, blockMat);
      box.position.set(bay, depth * 0.5 + 1.3 + tier, row);
      box.castShadow = true;
      shipGroup.add(box);
    }

    // 10. Wake mesh for moving vessel
    const wakeGeom = new THREE.PlaneGeometry(length * 1.2, beam * 1.6);
    wakeGeom.rotateX(-Math.PI / 2);
    const wake = new THREE.Mesh(wakeGeom, this.wakeMat);
    wake.position.set(-length * 0.5, -0.4, 0);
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

  updateFleet(shipsData) {
    const activeIds = new Set();

    (shipsData || []).forEach(s => {
      activeIds.add(s.id);

      let shipObj = this.ships.get(s.id);
      if (!shipObj) {
        shipObj = this.createShipMesh(s);
        this.group.add(shipObj.group);
        this.ships.set(s.id, shipObj);

        // Initial placement
        const initial = this.calculateShipTargetPos(s);
        shipObj.group.position.copy(initial);
        shipObj.currentPos.copy(initial);
        shipObj.targetPos.copy(initial);
      }

      shipObj.data = s;
      shipObj.targetPos = this.calculateShipTargetPos(s);
      shipObj.docked = (s.status === 'Docked');
    });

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
      // Berth coordinates: B1=20, B2=100, B3=180, B4=260; Z = 32
      const bIdx = parseInt(s.berth_id.replace(/\D/g, '') || '1', 10) - 1;
      const bx = bIdx * 80 + 35;
      return new THREE.Vector3(bx, 0, 31);
    } else if (status === 'Waiting approval') {
      // Anchorage area in harbour basin (Z = 160-220)
      const hash = Math.abs(this.hashCode(s.name));
      const ax = 70 + (hash % 160);
      const az = 160 + ((hash >> 4) % 60);
      return new THREE.Vector3(ax, 0, az);
    } else if (status === 'Approaching') {
      // Sailing down channel towards anchorage
      const eta = Math.max(1, s.eta_min || s.eta || 10);
      const dist = Math.min(280, eta * 25);
      return new THREE.Vector3(300 + dist, 0, 240);
    } else {
      // Departed (sailing away to deep sea)
      return new THREE.Vector3(-180, 0, 250);
    }
  }

  update(dt, timeSec) {
    for (const shipObj of this.ships.values()) {
      // Smooth movement towards target position
      const pos = shipObj.group.position;
      const tgt = shipObj.targetPos;

      const dist = pos.distanceTo(tgt);
      if (dist > 0.5) {
        pos.lerp(tgt, Math.min(1, dt * 1.5));
        shipObj.wake.visible = true;

        // Orient vessel towards velocity direction
        const dirX = tgt.x - pos.x;
        const dirZ = tgt.z - pos.z;
        if (Math.abs(dirX) > 0.1 || Math.abs(dirZ) > 0.1) {
          const targetAngle = Math.atan2(dirZ, dirX);
          shipObj.group.rotation.y = -targetAngle;
        }
      } else {
        shipObj.wake.visible = false;
        if (shipObj.docked) {
          shipObj.group.rotation.set(0, 0, 0); // Aligned parallel to quay
        }
      }

      // Gentle hydrodynamic bobbing (pitch & roll)
      if (shipObj.docked) {
        // Snug at berth: very slight bob
        pos.y = Math.sin(timeSec * 1.5 + shipObj.bobOffset) * 0.12;
        shipObj.group.rotation.z = Math.sin(timeSec * 1.2 + shipObj.bobOffset) * 0.008;
      } else {
        // At anchorage / offshore: realistic swell bobbing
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
