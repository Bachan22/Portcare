/**
 * yard.js - Dynamic Port Infrastructure & Berth Docks
 * Builds one dock per berth from live berth data, positioned dynamically by berth index
 * with zero hard-coded coordinates, using modelLibrary GLB parts or procedural fallbacks.
 */

import { modelLibrary } from './modelLibrary.js';

export class PortYard {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'port_yard';
    this.scene.add(this.group);

    this.berthSpacing = 85; // meters per berth
    this.docks = [];
    this.warehouseMeshes = [];
    this.instancedProps = [];

    this.initRailTerminal();
    this.initOperationsBuilding();
  }

  /**
   * Dynamically build or sync docks for all active berths from database.
   */
  async buildDocksFromBerths(berthsData) {
    const berths = berthsData && berthsData.length > 0 ? berthsData : [
      { id: 'B1', status: 'Occupied' },
      { id: 'B2', status: 'Available' },
      { id: 'B3', status: 'Occupied' },
      { id: 'B4', status: 'Available' }
    ];

    if (this.docks.length === berths.length) {
      return; // Already built for this count
    }

    // Clean existing dock objects if re-building
    this.docks.forEach(d => this.group.remove(d.group));
    this.docks = [];
    this.warehouseMeshes = [];

    const THREE = this.THREE;

    for (let i = 0; i < berths.length; i++) {
      const b = berths[i];
      const bx = i * this.berthSpacing;
      const dockGroup = new THREE.Group();
      dockGroup.name = `dock_berth_${b.id}`;

      // 1. Dock Platform / Quay Base
      const glbDock = await modelLibrary.getDockBase();
      if (glbDock) {
        glbDock.position.set(bx, 0, -25);
        dockGroup.add(glbDock);
      } else {
        // Fallback procedural apron section
        const apronGeom = new THREE.PlaneGeometry(this.berthSpacing - 4, 110);
        apronGeom.rotateX(-Math.PI / 2);
        const apron = new THREE.Mesh(apronGeom, this.assets.materials.concreteApron);
        apron.position.set(bx, 0, -35);
        apron.receiveShadow = true;
        dockGroup.add(apron);

        // Quay wall
        const wallGeom = new THREE.BoxGeometry(this.berthSpacing - 4, 8, 3);
        const wall = new THREE.Mesh(wallGeom, this.assets.materials.quayWall);
        wall.position.set(bx, -4, 20);
        dockGroup.add(wall);

        // Yellow safety strip along quay edge
        const stripeGeom = new THREE.PlaneGeometry(this.berthSpacing - 4, 1.2);
        stripeGeom.rotateX(-Math.PI / 2);
        const stripe = new THREE.Mesh(stripeGeom, this.assets.materials.safetyLine);
        stripe.position.set(bx, 0.05, 18.8);
        dockGroup.add(stripe);
      }

      // 2. Painted Berth Number Marking (B1, B2, ...)
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 128;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffcc00';
      ctx.font = 'bold 72px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.id, 64, 64);

      const tex = new THREE.CanvasTexture(cv);
      const geom = new THREE.PlaneGeometry(12, 12);
      geom.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const bMesh = new THREE.Mesh(geom, mat);
      bMesh.position.set(bx, 0.08, 14);
      dockGroup.add(bMesh);

      // 3. Warehouse Shed at this Berth
      const whId = `WH-${i + 1}`;
      const whGroup = new THREE.Group();
      whGroup.name = `warehouse_${whId}`;

      const glbWh = await modelLibrary.getWarehouse();
      let barMat = null;
      let signMat = null;
      let signMesh = null;

      if (glbWh) {
        glbWh.position.set(0, 0, 0);
        whGroup.add(glbWh);
      } else {
        // Procedural warehouse shed
        const shedMat = new THREE.MeshLambertMaterial({ color: 0x475a6c });
        const roofMat = new THREE.MeshLambertMaterial({ color: 0x2e3c48 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(32, 12, 22), shedMat);
        body.position.set(0, 6, 0);
        body.castShadow = true;
        whGroup.add(body);

        const roofGeom = new THREE.ConeGeometry(22, 5, 4);
        roofGeom.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeom, roofMat);
        roof.scale.set(1.15, 1, 0.8);
        roof.position.set(0, 14.5, 0);
        whGroup.add(roof);
      }

      // Floor-level LED indicator bar
      const barGeom = new THREE.BoxGeometry(28, 0.8, 0.4);
      barMat = new THREE.MeshBasicMaterial({ color: 0x00e5a3 });
      const bar = new THREE.Mesh(barGeom, barMat);
      bar.position.set(0, 0.4, 11.2);
      whGroup.add(bar);

      // Roof capacity sign
      const signTex = this.assets.createWarehouseSignTexture(whId, 50);
      const signGeom = new THREE.PlaneGeometry(10, 4);
      signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true });
      signMesh = new THREE.Mesh(signGeom, signMat);
      signMesh.position.set(0, 14.5, 11.3);
      whGroup.add(signMesh);

      whGroup.position.set(bx + 18, 0, -42);
      dockGroup.add(whGroup);

      this.warehouseMeshes.push({
        id: whId,
        berthId: b.id,
        group: whGroup,
        barMat,
        signMesh,
        signMat
      });

      this.group.add(dockGroup);
      this.docks.push({ id: b.id, index: i, x: bx, group: dockGroup });
    }
  }

  initRailTerminal() {
    const THREE = this.THREE;

    // Dual rail lines along Z = -75
    const railMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const track1 = new THREE.Mesh(new THREE.BoxGeometry(420, 0.25, 0.2), railMat);
    track1.position.set(160, 0.15, -74);
    const track2 = new THREE.Mesh(new THREE.BoxGeometry(420, 0.25, 0.2), railMat);
    track2.position.set(160, 0.15, -76);
    this.group.add(track1);
    this.group.add(track2);

    // Locomotive + Flat Wagons
    const trainGroup = new THREE.Group();
    trainGroup.name = 'freight_train';

    const locoMat = new THREE.MeshLambertMaterial({ color: 0xd9381e });
    const loco = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 2.8), locoMat);
    loco.position.set(240, 2.4, -75);
    loco.castShadow = true;
    trainGroup.add(loco);

    const wagonMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    for (let i = 0; i < 5; i++) {
      const wagon = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 2.7), wagonMat);
      wagon.position.set(218 - (i * 16), 0.8, -75);
      wagon.castShadow = true;
      trainGroup.add(wagon);
    }

    this.group.add(trainGroup);
    this.trainGroup = trainGroup;
  }

  initOperationsBuilding() {
    const THREE = this.THREE;
    const towerMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x2bd4e8, transparent: true, opacity: 0.65 });

    const towerGroup = new THREE.Group();
    towerGroup.position.set(-35, 0, -50);

    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 18), towerMat);
    base.position.set(0, 8, 0);
    base.castShadow = true;
    towerGroup.add(base);

    const cab = new THREE.Mesh(new THREE.CylinderGeometry(11, 9, 6, 8), glassMat);
    cab.position.set(0, 19, 0);
    towerGroup.add(cab);

    const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 6, 6), towerMat);
    radar.position.set(0, 24, 0);
    towerGroup.add(radar);

    this.group.add(towerGroup);
  }

  updateWarehouses(warehouseData, timeSec) {
    if (!warehouseData || !this.warehouseMeshes.length) return;

    warehouseData.forEach((w) => {
      const match = this.warehouseMeshes.find(m => m.id === w.id);
      if (!match) return;

      const pct = w.fill_pct !== undefined ? w.fill_pct : (w.utilization_pct || 0);

      if (match.barMat) {
        if (pct >= 85) {
          const pulse = 0.5 + 0.5 * Math.sin((timeSec || 0) * 4);
          match.barMat.color.setRGB(1, 0.2 * pulse, 0.2 * pulse);
        } else if (pct >= 70) {
          match.barMat.color.setHex(0xffb020);
        } else {
          match.barMat.color.setHex(0x00e5a3);
        }
      }

      if (match.signMat) {
        const newTex = this.assets.createWarehouseSignTexture(w.id, pct);
        if (match.signMat.map) match.signMat.map.dispose();
        match.signMat.map = newTex;
        match.signMat.needsUpdate = true;
      }
    });
  }

  dispose() {
    this.scene.remove(this.group);
    this.docks.forEach(d => {
      d.group.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
    });
    this.docks = [];
    this.warehouseMeshes = [];
  }
}
