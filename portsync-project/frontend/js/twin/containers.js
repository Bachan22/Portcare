/**
 * containers.js - High-Performance InstancedMesh Container Manager
 * Uses container geometry from frontend/models/Containers/ GLBs.
 * Supports setColorAt for live stage, cargo, and priority color modes.
 */

import { modelLibrary } from './modelLibrary.js';

export class ContainerManager {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;
    this.berthSpacing = 85;

    this.maxTracked = 160;
    this.maxFiller = 800;

    this.colorMode = 'stage'; // 'stage', 'cargo', 'priority'
    this.trackedContainers = [];
    this.trackedMap = new Map();

    // Reusable math objects
    this.dummy = new this.THREE.Object3D();
    this.tempColor = new this.THREE.Color();

    this.initInstancedMeshes();
  }

  async initInstancedMeshes() {
    const THREE = this.THREE;

    // Load high-fidelity container geometry from models/Containers/
    const { geometry, material } = await modelLibrary.getContainerGeometryAndMaterial();

    // 1. InstancedMesh for Tracked Database Containers
    this.meshTracked = new THREE.InstancedMesh(geometry, material, this.maxTracked);
    this.meshTracked.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.meshTracked.castShadow = true;
    this.meshTracked.receiveShadow = true;
    this.meshTracked.name = 'containers_tracked';
    this.meshTracked.count = 0;
    this.scene.add(this.meshTracked);

    // 2. InstancedMesh for Cosmetic Filler Containers on Ship & Yard
    this.meshFiller = new THREE.InstancedMesh(geometry, material, this.maxFiller);
    this.meshFiller.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.meshFiller.castShadow = true;
    this.meshFiller.receiveShadow = true;
    this.meshFiller.name = 'containers_filler';
    this.meshFiller.count = 0;
    this.scene.add(this.meshFiller);

    // 3. Selection outline
    const wireGeom = new THREE.BoxGeometry(6.4, 2.8, 2.6);
    this.selectionOutline = new THREE.Mesh(wireGeom, this.assets.materials.trackedGlow);
    this.selectionOutline.visible = false;
    this.scene.add(this.selectionOutline);

    this.initFillerStacks();
  }

  initFillerStacks() {
    const THREE = this.THREE;
    const mutedPalette = [0x2b547e, 0x9e2a2b, 0xc85a17, 0x4a5d4e, 0x6b7a82, 0xdce1e3];
    let idx = 0;

    // Populate yard filler stacks across 4 berths (Block 1-4)
    for (let b = 0; b < 4; b++) {
      const bx = (b + 0.5) * this.berthSpacing;
      for (let r = 0; r < 4; r++) {
        const z = -20 - (r * 3.6);
        for (let s = 0; s < 5; s++) {
          const x = bx - 14 + (s * 6.5);
          const stackHeight = 2 + Math.floor(Math.random() * 3);
          for (let h = 0; h < stackHeight; h++) {
            if (idx >= this.maxFiller) break;

            const y = 1.3 + (h * 2.6);
            const jx = (Math.random() - 0.5) * 0.06;
            const jz = (Math.random() - 0.5) * 0.06;

            this.dummy.position.set(x + jx, y, z + jz);
            this.dummy.rotation.set(0, 0, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();

            this.meshFiller.setMatrixAt(idx, this.dummy.matrix);

            const baseHex = mutedPalette[Math.floor(Math.random() * mutedPalette.length)];
            this.tempColor.setHex(baseHex);
            this.meshFiller.setColorAt(idx, this.tempColor);

            idx++;
          }
        }
      }
    }

    this.meshFiller.count = idx;
    this.meshFiller.instanceMatrix.needsUpdate = true;
    if (this.meshFiller.instanceColor) this.meshFiller.instanceColor.needsUpdate = true;
  }

  updateTracked(containers, berths, ships) {
    if (!this.meshTracked) return;

    this.trackedContainers = containers || [];
    this.trackedMap.clear();

    const count = Math.min(this.trackedContainers.length, this.maxTracked);
    this.meshTracked.count = count;

    const shipLocMap = new Map();
    (ships || []).forEach(s => shipLocMap.set(s.name, s));

    for (let i = 0; i < count; i++) {
      const c = this.trackedContainers[i];
      this.trackedMap.set(c.id, i);

      const pos = this.computeContainerPosition(c, i, shipLocMap);

      this.dummy.position.copy(pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.meshTracked.setMatrixAt(i, this.dummy.matrix);

      const color = this.getContainerColor(c);
      this.meshTracked.setColorAt(i, color);
    }

    this.meshTracked.instanceMatrix.needsUpdate = true;
    if (this.meshTracked.instanceColor) {
      this.meshTracked.instanceColor.needsUpdate = true;
    }
  }

  computeContainerPosition(c, index, shipLocMap) {
    const THREE = this.THREE;
    const stage = c.stage;

    if (stage === 0) {
      // Stage 0: On Ship
      const ship = shipLocMap.get(c.ship_id);
      if (ship && ship.status === 'Docked' && (ship.berth_id || ship.berth)) {
        const bIdx = parseInt(String(ship.berth_id || ship.berth).replace(/\D/g, '') || '1', 10) - 1;
        const bx = (bIdx + 0.5) * this.berthSpacing;
        const bay = (index % 4) * 6.5;
        const tier = Math.floor((index % 8) / 4) * 2.6;
        return new THREE.Vector3(bx + bay - 10, 8.5 + tier, 29.5);
      } else {
        const bay = (index % 3) * 6.5;
        const tier = Math.floor((index % 6) / 3) * 2.6;
        return new THREE.Vector3(140 + bay, 8.5 + tier, 160);
      }
    } else if (stage === 1) {
      // Stage 1: Quay Apron under crane
      const slot = index % 6;
      const bIdx = Math.floor(index / 6) % 4;
      const x = (bIdx + 0.5) * this.berthSpacing + (slot * 6.4) - 16;
      return new THREE.Vector3(x, 1.3, 12);
    } else if (stage === 2) {
      // Stage 2: Yard Stacks in Warehouse block
      const whNum = parseInt((c.warehouse_id || 'WH-1').replace(/\D/g, '') || '1', 10) - 1;
      const bx = (whNum + 0.5) * this.berthSpacing;
      const slot = index % 4;
      const row = Math.floor((index % 12) / 4);
      const tier = Math.floor(index / 12) * 2.6;
      return new THREE.Vector3(bx + (slot * 6.5) - 8, 1.3 + tier, -20 - (row * 3.4));
    } else if (stage === 3) {
      // Stage 3: In Transit on Rail Wagons
      const slot = index % 5;
      return new THREE.Vector3(60 + (slot * 16), 2.2, -75);
    } else {
      // Stage 4: Delivered
      return new THREE.Vector3(380 + (index * 7), 1.3, -90);
    }
  }

  getContainerColor(c) {
    if (this.colorMode === 'stage') {
      switch (c.stage) {
        case 0: return this.tempColor.setHex(0xff7a33); // Orange: Waiting
        case 1: return this.tempColor.setHex(0xffb020); // Amber: Allocated
        case 2: return this.tempColor.setHex(0x2bd4e8); // Cyan: Yard
        case 3: return this.tempColor.setHex(0x2680eb); // Blue: In transit
        case 4: default: return this.tempColor.setHex(0x718096); // Slate: Delivered
      }
    } else if (this.colorMode === 'cargo') {
      if (c.cargo_type === 'Reefer') return this.tempColor.setHex(0xe8f4f8);
      if (c.cargo_type === 'Hazmat') return this.tempColor.setHex(0xff5722);
      return this.tempColor.setHex(0x2b547e);
    } else if (this.colorMode === 'priority') {
      if (c.priority === 'High') return this.tempColor.setHex(0xff3b30);
      if (c.priority === 'Medium') return this.tempColor.setHex(0x2bd4e8);
      return this.tempColor.setHex(0x8a99a8);
    }
    return this.tempColor.setHex(0x2bd4e8);
  }

  setColorMode(mode) {
    this.colorMode = mode;
    if (!this.meshTracked) return;

    const count = this.meshTracked.count;
    for (let i = 0; i < count; i++) {
      const c = this.trackedContainers[i];
      if (c) {
        const color = this.getContainerColor(c);
        this.meshTracked.setColorAt(i, color);
      }
    }
    if (this.meshTracked.instanceColor) {
      this.meshTracked.instanceColor.needsUpdate = true;
    }
  }

  highlightContainer(id) {
    if (!id || !this.trackedMap.has(id)) {
      this.selectionOutline.visible = false;
      return;
    }
    const idx = this.trackedMap.get(id);
    this.meshTracked.getMatrixAt(idx, this.dummy.matrix);
    this.selectionOutline.position.setFromMatrixPosition(this.dummy.matrix);
    this.selectionOutline.visible = true;
  }

  getContainerByIndex(idx) {
    return this.trackedContainers[idx] || null;
  }

  dispose() {
    this.scene.remove(this.meshTracked);
    this.scene.remove(this.meshFiller);
    this.scene.remove(this.selectionOutline);
    if (this.meshTracked) this.meshTracked.dispose();
    if (this.meshFiller) this.meshFiller.dispose();
    if (this.selectionOutline) this.selectionOutline.geometry.dispose();
  }
}
