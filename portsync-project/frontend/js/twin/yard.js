/**
 * yard.js - Port Infrastructure & Terminal Yard
 * Apron, Berth Markings (B1-B4), Warehouses with Fill Indicators, Rail Yard & Instanced Props.
 */

export class PortYard {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'port_yard';
    this.scene.add(this.group);

    this.warehouseMeshes = [];
    this.instancedProps = [];

    this.initApron();
    this.initBerthMarkings();
    this.initInstancedProps();
    this.initWarehouses();
    this.initRailTerminal();
    this.initOperationsBuilding();
  }

  initApron() {
    const THREE = this.THREE;

    // Main concrete apron: 320m wide (X: -20 to 300), 110m deep (Z: -90 to 20)
    const apronGeom = new THREE.PlaneGeometry(320, 110, 8, 4);
    apronGeom.rotateX(-Math.PI / 2);
    this.apron = new THREE.Mesh(apronGeom, this.assets.materials.concreteApron);
    this.apron.position.set(140, 0, -35);
    this.apron.receiveShadow = true;
    this.group.add(this.apron);

    // Quay Wall (vertical concrete bulkhead facing water)
    const wallGeom = new THREE.BoxGeometry(320, 8, 3);
    const wall = new THREE.Mesh(wallGeom, this.assets.materials.quayWall);
    wall.position.set(140, -4, 20);
    this.group.add(wall);

    // Yellow safety strip along quay edge
    const stripeGeom = new THREE.PlaneGeometry(320, 1.2);
    stripeGeom.rotateX(-Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeom, this.assets.materials.safetyLine);
    stripe.position.set(140, 0.05, 18.8);
    this.group.add(stripe);
  }

  initBerthMarkings() {
    const THREE = this.THREE;
    const berths = ['B1', 'B2', 'B3', 'B4'];

    berths.forEach((bName, i) => {
      const bx = i * 80 + 20;

      // Canvas for painted Berth text
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 128;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffcc00';
      ctx.font = 'bold 72px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bName, 64, 64);

      const tex = new THREE.CanvasTexture(cv);
      const geom = new THREE.PlaneGeometry(12, 12);
      geom.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(bx, 0.08, 14);
      this.group.add(mesh);
    });
  }

  initInstancedProps() {
    const THREE = this.THREE;

    // 1. Instanced Bollards along quay (every 10m from X= -10 to 290)
    const bollardCount = 31;
    const bollardMesh = new THREE.InstancedMesh(
      this.assets.geometries.bollard,
      this.assets.materials.bollard,
      bollardCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bollardCount; i++) {
      dummy.position.set(-10 + i * 10, 0.55, 19.2);
      dummy.updateMatrix();
      bollardMesh.setMatrixAt(i, dummy.matrix);
    }
    bollardMesh.castShadow = true;
    this.group.add(bollardMesh);
    this.instancedProps.push(bollardMesh);

    // 2. Instanced Fenders along quay wall
    const fenderCount = 31;
    const fenderMesh = new THREE.InstancedMesh(
      this.assets.geometries.fender,
      this.assets.materials.fender,
      fenderCount
    );
    for (let i = 0; i < fenderCount; i++) {
      dummy.position.set(-10 + i * 10, -1.8, 21.6);
      dummy.updateMatrix();
      fenderMesh.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(fenderMesh);
    this.instancedProps.push(fenderMesh);

    // 3. High Mast Floodlight Towers (4 along terminal)
    const mastCount = 5;
    const mastMesh = new THREE.InstancedMesh(
      this.assets.geometries.lightPole,
      this.assets.materials.lightPole,
      mastCount
    );
    for (let i = 0; i < mastCount; i++) {
      dummy.position.set(0 + i * 70, 11, -30);
      dummy.updateMatrix();
      mastMesh.setMatrixAt(i, dummy.matrix);
    }
    mastMesh.castShadow = true;
    this.group.add(mastMesh);
    this.instancedProps.push(mastMesh);
  }

  initWarehouses() {
    const THREE = this.THREE;
    const whConfigs = [
      { id: 'WH-1', name: 'WH-A (General)', x: 180, z: -40, cap: 50 },
      { id: 'WH-2', name: 'WH-B (Cold Chain)', x: 220, z: -40, cap: 50 },
      { id: 'WH-3', name: 'WH-C (Dangerous)', x: 260, z: -40, cap: 50 }
    ];

    const shedMat = new THREE.MeshLambertMaterial({ color: 0x475a6c });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x2e3c48 });

    whConfigs.forEach((wh) => {
      const whGroup = new THREE.Group();
      whGroup.name = `warehouse_${wh.id}`;

      // Shed Body
      const bodyGeom = new THREE.BoxGeometry(32, 12, 22);
      const body = new THREE.Mesh(bodyGeom, shedMat);
      body.position.set(0, 6, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      whGroup.add(body);

      // Pitched Corrugated Roof
      const roofGeom = new THREE.ConeGeometry(22, 5, 4);
      roofGeom.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeom, roofMat);
      roof.scale.set(1.15, 1, 0.8);
      roof.position.set(0, 14.5, 0);
      whGroup.add(roof);

      // Floor-level LED indicator bar (pulsing if >= 85%)
      const barGeom = new THREE.BoxGeometry(32.4, 0.8, 0.4);
      const barMat = new THREE.MeshBasicMaterial({ color: 0x00e5a3 });
      const bar = new THREE.Mesh(barGeom, barMat);
      bar.position.set(0, 0.4, 11.2);
      whGroup.add(bar);

      // Roof capacity sign
      const signTex = this.assets.createWarehouseSignTexture(wh.id, 50);
      const signGeom = new THREE.PlaneGeometry(10, 4);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true });
      const sign = new THREE.Mesh(signGeom, signMat);
      sign.position.set(0, 15, 11.3);
      whGroup.add(sign);

      whGroup.position.set(wh.x, 0, wh.z);
      this.group.add(whGroup);

      this.warehouseMeshes.push({
        id: wh.id,
        group: whGroup,
        barMat,
        signMesh: sign,
        signMat,
        baseName: wh.name
      });
    });
  }

  initRailTerminal() {
    const THREE = this.THREE;

    // Dual rail lines along Z = -75
    const railMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const track1 = new THREE.Mesh(new THREE.BoxGeometry(300, 0.25, 0.2), railMat);
    track1.position.set(140, 0.15, -74);
    const track2 = new THREE.Mesh(new THREE.BoxGeometry(300, 0.25, 0.2), railMat);
    track2.position.set(140, 0.15, -76);
    this.group.add(track1);
    this.group.add(track2);

    // Locomotive + Flat Wagons
    const trainGroup = new THREE.Group();
    trainGroup.name = 'freight_train';

    // Locomotive
    const locoMat = new THREE.MeshLambertMaterial({ color: 0xd9381e });
    const loco = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 2.8), locoMat);
    loco.position.set(220, 2.4, -75);
    loco.castShadow = true;
    trainGroup.add(loco);

    // 4 Flat wagons
    const wagonMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    for (let i = 0; i < 4; i++) {
      const wagon = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 2.7), wagonMat);
      wagon.position.set(198 - (i * 16), 0.8, -75);
      wagon.castShadow = true;
      trainGroup.add(wagon);
    }

    this.group.add(trainGroup);
    this.trainGroup = trainGroup;
  }

  initOperationsBuilding() {
    const THREE = this.THREE;

    // Modern glass-and-concrete port control tower
    const towerMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x2bd4e8, transparent: true, opacity: 0.65 });

    const towerGroup = new THREE.Group();
    towerGroup.position.set(-8, 0, -50);

    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 18), towerMat);
    base.position.set(0, 8, 0);
    base.castShadow = true;
    towerGroup.add(base);

    const cab = new THREE.Mesh(new THREE.CylinderGeometry(11, 9, 6, 8), glassMat);
    cab.position.set(0, 19, 0);
    towerGroup.add(cab);

    // Radar dish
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

      // Color coding: < 70% Green, 70-84% Amber, >= 85% Pulsing Red
      if (pct >= 85) {
        const pulse = 0.5 + 0.5 * Math.sin((timeSec || 0) * 4);
        match.barMat.color.setRGB(1, 0.2 * pulse, 0.2 * pulse);
      } else if (pct >= 70) {
        match.barMat.color.setHex(0xffb020);
      } else {
        match.barMat.color.setHex(0x00e5a3);
      }

      // Update texture on capacity sign
      const newTex = this.assets.createWarehouseSignTexture(w.id, pct);
      if (match.signMat.map) match.signMat.map.dispose();
      match.signMat.map = newTex;
      match.signMat.needsUpdate = true;
    });
  }

  dispose() {
    this.scene.remove(this.group);
    this.instancedProps.forEach(p => p.dispose());
  }
}
