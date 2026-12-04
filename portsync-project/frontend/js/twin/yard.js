/**
 * yard.js - Dynamic Port Infrastructure & Berth Docks
 * Builds ONE continuous shared land platform (apron, yard, roads, rail) sized from live berth count.
 * Docks touch side-by-side along ONE straight quay edge with spacing derived dynamically
 * from normalized modelLibrary dock bounding box. Zero inland water, zero gaps.
 */

import { modelLibrary } from './modelLibrary.js';
import { layout } from './layout.js';

export class PortYard {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);

    this.group = new this.THREE.Group();
    this.group.name = 'port_yard';
    this.scene.add(this.group);

    this.berthSpacing = layout.berthSpacing; // Derived dynamically from dock bounding box
    this.docks = [];
    this.warehouseMeshes = [];
    this.sharedPlatform = null;
    this.railGroup = null;

    this.initRailTerminal(layout.totalQuayLength());
    this.initOperationsBuilding();
  }

  /**
   * Dynamically build or sync docks for all active berths from database.
   * Renders ONE continuous land platform under the whole terminal.
   */
  async buildDocksFromBerths(berthsData) {
    const berths = berthsData && berthsData.length > 0 ? berthsData : [
      { id: 'B1', status: 'Vacant' },
      { id: 'B2', status: 'Occupied' },
      { id: 'B3', status: 'Maintenance' },
      { id: 'B4', status: 'Vacant' }
    ];

    const THREE = this.THREE;

    // 1. Derive real berth spacing from normalized dock model bounding box (no magic numbers)
    const sampleDock = await modelLibrary.getDockBase();
    let slabLength = 80;
    let slabDepth = 45;
    if (sampleDock) {
      const b3 = new THREE.Box3().setFromObject(sampleDock);
      const sz = new THREE.Vector3();
      b3.getSize(sz);
      if (sz.x > 0) slabLength = Math.round(sz.x);
      if (sz.z > 0) slabDepth = Math.round(sz.z);
    }
    layout.setBerths(berths, slabLength);
    this.berthSpacing = layout.berthSpacing;

    const totalQuayLength = layout.totalQuayLength();

    // Clean existing dock objects if re-building
    this.docks.forEach(d => this.group.remove(d.group));
    this.docks = [];
    this.warehouseMeshes = [];

    // 2. Build ONE shared land platform (apron, yard, roads) under the whole terminal
    if (this.sharedPlatform) {
      this.group.remove(this.sharedPlatform);
    }

    const platformGroup = new THREE.Group();
    platformGroup.name = 'shared_terminal_platform';

    const terminalMinX = -50;
    const terminalMaxX = totalQuayLength + 50;
    const totalPlatformWidth = terminalMaxX - terminalMinX;
    const totalPlatformDepth = 120; // Z from -100 (behind rail) to +20 (quay edge)
    const platformCenterX = (terminalMinX + terminalMaxX) / 2;
    const platformCenterZ = (20 - 100) / 2; // -40

    // Solid concrete ground platform foundation
    const groundGeom = new THREE.BoxGeometry(totalPlatformWidth, 4, totalPlatformDepth);
    const groundMesh = new THREE.Mesh(groundGeom, this.assets.materials.concreteApron);
    groundMesh.position.set(platformCenterX, -2, platformCenterZ);
    groundMesh.receiveShadow = true;
    platformGroup.add(groundMesh);

    // Quay wall facing seaward side (+Z at Z = 20)
    const wallGeom = new THREE.BoxGeometry(totalPlatformWidth, 8, 3);
    const wallMesh = new THREE.Mesh(wallGeom, this.assets.materials.quayWall);
    wallMesh.position.set(platformCenterX, -4, 18.5);
    platformGroup.add(wallMesh);

    // Continuous yellow safety line along entire straight quay edge
    const safetyGeom = new THREE.PlaneGeometry(totalQuayLength, 1.2);
    safetyGeom.rotateX(-Math.PI / 2);
    const safetyMesh = new THREE.Mesh(safetyGeom, this.assets.materials.safetyLine);
    safetyMesh.position.set(totalQuayLength / 2, 0.06, 19.4);
    platformGroup.add(safetyMesh);

    // 3. Continuous connected road network ribbon meshes (Gate -> Main Quay -> Yard -> Aprons -> Rail)
    this.createRoadNetworkMeshes(platformGroup, berths.length, slabLength, totalQuayLength);

    this.sharedPlatform = platformGroup;
    this.group.add(platformGroup);

    // 4. Place individual berth dock slabs touching edge-to-edge (spacing = slabLength)
    for (let i = 0; i < berths.length; i++) {
      const b = berths[i];
      // Center of berth slab i along X
      const bx = (i + 0.5) * slabLength;
      const dockGroup = new THREE.Group();
      dockGroup.name = `dock_berth_${b.id}`;
      dockGroup.userData = { type: 'berth', id: b.id, berth: b };

      // (a) Berth Quay Slab from modelLibrary
      const glbDock = await modelLibrary.getDockBase();
      if (glbDock) {
        // Measure dock top to guarantee walking surface top is strictly flush at y = 0
        const dockBBox = new THREE.Box3().setFromObject(glbDock);
        const topY = dockBBox.max.y;
        // Seaward edge of slab aligns exactly with Z = 20, top flush at y = 0
        glbDock.position.set(bx, -topY, 20 - slabDepth / 2);
        dockGroup.add(glbDock);
      } else {
        // Fallback procedural apron block touching adjacent slabs (flush at y = 0)
        const apronGeom = new THREE.PlaneGeometry(slabLength, slabDepth);
        apronGeom.rotateX(-Math.PI / 2);
        const apron = new THREE.Mesh(apronGeom, this.assets.materials.concreteApron);
        apron.position.set(bx, 0.0, 20 - slabDepth / 2);
        apron.receiveShadow = true;
        dockGroup.add(apron);
      }

      // (b) Painted Berth Number Marking (B1, B2, ...)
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
      const bGeom = new THREE.PlaneGeometry(12, 12);
      bGeom.rotateX(-Math.PI / 2);
      const bMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const bMesh = new THREE.Mesh(bGeom, bMat);
      bMesh.position.set(bx, 0.05, 14);
      dockGroup.add(bMesh);

      // (c) Warehouse Shed behind this Berth
      const whId = `WH-${i + 1}`;
      const whGroup = new THREE.Group();
      whGroup.name = `warehouse_${whId}`;
      whGroup.userData = { type: 'warehouse', id: whId, berthId: b.id };

      const glbWh = await modelLibrary.getWarehouse();
      let barMat = null;
      let signMat = null;
      let signMesh = null;

      if (glbWh) {
        glbWh.position.set(0, 0, 0);
        whGroup.add(glbWh);
      } else {
        // Procedural warehouse shed fallback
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

      // Warehouse situated in yard behind the berth
      whGroup.position.set(bx, 0, -45);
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

    // 5. Update rail terminal to match total terminal width
    this.initRailTerminal(totalQuayLength);
  }

  getDockByMesh(mesh) {
    let curr = mesh;
    while (curr && curr !== this.group && curr.parent) {
      if (curr.name && curr.name.startsWith('dock_berth_')) {
        const berthId = curr.name.replace('dock_berth_', '');
        return this.docks.find(d => d.id === berthId) || { id: berthId, group: curr };
      }
      curr = curr.parent;
    }
    return null;
  }

  getWarehouseByMesh(mesh) {
    let curr = mesh;
    while (curr && curr !== this.group && curr.parent) {
      if (curr.name && curr.name.startsWith('warehouse_')) {
        const whId = curr.name.replace('warehouse_', '');
        return this.warehouseMeshes.find(w => w.id === whId) || { id: whId, group: curr };
      }
      curr = curr.parent;
    }
    return null;
  }

  /**
   * Continuous connected road network ribbon meshes on the shared platform.
   * Uniform elevation y = 0.08 to prevent z-fighting; clean overlaps at junctions.
   */
  createRoadNetworkMeshes(parentGroup, berthCount, slabLength, totalQuayLength) {
    const THREE = this.THREE;
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x24282f, roughness: 0.85 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xedf2f7 });

    const roadGroup = new THREE.Group();
    roadGroup.name = 'terminal_road_network';

    const minX = -35;
    const maxX = totalQuayLength + 35;
    const totalRoadSpan = maxX - minX;
    const roadCenterX = (minX + maxX) / 2;

    const addRoadPlane = (w, d, x, z) => {
      const geom = new THREE.PlaneGeometry(w, d);
      geom.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geom, roadMat);
      mesh.position.set(x, 0.08, z);
      mesh.receiveShadow = true;
      roadGroup.add(mesh);
      return mesh;
    };

    const addCenterLine = (w, d, x, z, mat = yellowLineMat) => {
      const geom = new THREE.PlaneGeometry(w, d);
      geom.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(x, 0.09, z);
      roadGroup.add(mesh);
      return mesh;
    };

    // 1. Main Quay Road (Parallel to quay edge behind crane rails, Z = 6)
    addRoadPlane(totalRoadSpan, 9.5, roadCenterX, 6);
    addCenterLine(totalRoadSpan - 20, 0.35, roadCenterX, 6);

    // 2. Yard Distribution Road (In front of warehouses, Z = -30)
    addRoadPlane(totalRoadSpan, 8.5, roadCenterX, -30);
    addCenterLine(totalRoadSpan - 20, 0.35, roadCenterX, -30);

    // 3. Rail Service Road (Along rail terminal, Z = -65)
    addRoadPlane(totalRoadSpan, 8.5, roadCenterX, -65);
    addCenterLine(totalRoadSpan - 20, 0.35, roadCenterX, -65);

    // 4. West Perimeter Interconnect (Connects Gate -> Rail -> Yard -> Quay)
    const westLen = 78; // from Z = -70 to Z = 8
    addRoadPlane(8.5, westLen, -25, -31);
    addCenterLine(0.35, westLen - 10, -25, -31);

    // Gate entry road extension out to terminal boundary (X = -45 to -25, Z = -45)
    addRoadPlane(24, 8.5, -35, -45);
    addCenterLine(22, 0.35, -35, -45);

    // Gate stop bar
    const stopGeom = new THREE.PlaneGeometry(8, 0.8);
    stopGeom.rotateX(-Math.PI / 2);
    const stopBar = new THREE.Mesh(stopGeom, whiteLineMat);
    stopBar.position.set(-32, 0.095, -45);
    roadGroup.add(stopBar);

    // 5. East Perimeter Interconnect (Connects Quay -> Yard -> Rail on east end)
    addRoadPlane(8.5, westLen, totalQuayLength + 25, -31);
    addCenterLine(0.35, westLen - 10, totalQuayLength + 25, -31);

    // 6. Berth Cross Lanes (Connecting Yard Road Z = -30 to Quay Road Z = 6 at each berth)
    for (let i = 0; i < berthCount; i++) {
      const bx = (i + 0.5) * slabLength;
      addRoadPlane(7.5, 36, bx, -12);
      addCenterLine(0.3, 30, bx, -12, whiteLineMat);
    }

    parentGroup.add(roadGroup);
  }

  initRailTerminal(totalQuayLength = 320) {
    if (this.railGroup) {
      this.group.remove(this.railGroup);
    }
    const THREE = this.THREE;
    const railGroup = new THREE.Group();
    railGroup.name = 'terminal_rail_system';

    const trackSpan = totalQuayLength + 80;
    const trackCenterX = totalQuayLength / 2;

    // Dual rail lines along Z = -74 and Z = -76
    const railMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const track1 = new THREE.Mesh(new THREE.BoxGeometry(trackSpan, 0.25, 0.2), railMat);
    track1.position.set(trackCenterX, 0.15, -74);
    const track2 = new THREE.Mesh(new THREE.BoxGeometry(trackSpan, 0.25, 0.2), railMat);
    track2.position.set(trackCenterX, 0.15, -76);
    railGroup.add(track1);
    railGroup.add(track2);

    // Locomotive + Flat Wagons
    const trainGroup = new THREE.Group();
    trainGroup.name = 'freight_train';

    const locoMat = new THREE.MeshLambertMaterial({ color: 0xd9381e });
    const loco = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 2.8), locoMat);
    loco.position.set(trackCenterX + 60, 2.4, -75);
    loco.castShadow = true;
    trainGroup.add(loco);

    const wagonMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    for (let i = 0; i < 5; i++) {
      const wagon = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 2.7), wagonMat);
      wagon.position.set(trackCenterX + 38 - (i * 16), 0.8, -75);
      wagon.castShadow = true;
      trainGroup.add(wagon);
    }

    railGroup.add(trainGroup);
    this.railGroup = railGroup;
    this.group.add(railGroup);
  }

  initOperationsBuilding() {
    const THREE = this.THREE;
    const towerMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const trimMat = new THREE.MeshLambertMaterial({ color: 0x475a6c });

    const towerGroup = new THREE.Group();
    towerGroup.position.set(-38, 0, -50);

    // Office building block (base sits exactly on ground level y = 0)
    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 18), towerMat);
    base.position.set(0, 8, 0);
    base.castShadow = true;
    towerGroup.add(base);

    // Solid equipment penthouse roof trim (no cyan translucent dome)
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 12), trimMat);
    penthouse.position.set(0, 17.5, 0);
    penthouse.castShadow = true;
    towerGroup.add(penthouse);

    const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 6, 6), trimMat);
    radar.position.set(0, 22, 0);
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
