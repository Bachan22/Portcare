/**
 * containers.js - InstancedMesh Container Manager
 * Handles tracked database containers + cosmetic filler stacks with zero per-frame allocations.
 * Single draw-call instanced rendering with color-per-instance.
 */

export class ContainerManager {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;

    this.maxTracked = 120;
    this.maxFiller = 600;
    this.totalCapacity = this.maxTracked + this.maxFiller;

    this.colorMode = 'stage'; // 'stage', 'cargo', 'priority'
    this.trackedContainers = [];
    this.fillerContainers = [];

    // Map container ID to instance index
    this.trackedMap = new Map();

    // Reusable math objects to prevent GC thrashing
    this.dummy = new this.THREE.Object3D();
    this.tempColor = new this.THREE.Color();

    this.initInstancedMeshes();
  }

  initInstancedMeshes() {
    const THREE = this.THREE;
    const geom = this.assets.geometries.container20;
    const mat = this.assets.materials.containerInstanced;

    // 1. InstancedMesh for Tracked Containers
    this.meshTracked = new THREE.InstancedMesh(geom, mat, this.maxTracked);
    this.meshTracked.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.meshTracked.castShadow = true;
    this.meshTracked.receiveShadow = true;
    this.meshTracked.name = 'containers_tracked';
    this.meshTracked.count = 0;
    this.scene.add(this.meshTracked);

    // 2. InstancedMesh for Cosmetic Filler Containers
    this.meshFiller = new THREE.InstancedMesh(geom, mat, this.maxFiller);
    this.meshFiller.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.meshFiller.castShadow = true;
    this.meshFiller.receiveShadow = true;
    this.meshFiller.name = 'containers_filler';
    this.meshFiller.count = 0;
    this.scene.add(this.meshFiller);

    // 3. Selection / Focus Ring Mesh
    const wireGeom = new THREE.BoxGeometry(6.2, 2.7, 2.58);
    this.selectionOutline = new THREE.Mesh(wireGeom, this.assets.materials.trackedGlow);
    this.selectionOutline.visible = false;
    this.scene.add(this.selectionOutline);

    this.initFillerYardStacks();
  }

  // Pre-generate static yard filler stacks so the terminal feels realistic and full
  initFillerYardStacks() {
    const THREE = this.THREE;
    const mutedPalette = [
      0x2b547e, // steel blue
      0x9e2a2b, // brick red
      0xc85a17, // rust orange
      0x4a5d4e, // olive green
      0x6b7a82, // muted grey
      0xdce1e3  // white
    ];

    let idx = 0;
    // 3 Yard blocks (Block A, B, C)
    const blockX = [10, 45, 80];
    for (const bx of blockX) {
      for (let r = 0; r < 4; r++) { // 4 rows
        const z = -25 - (r * 3.4);
        for (let b = 0; b < 6; b++) { // 6 bays
          const x = bx + (b * 6.5);
          const stackHeight = 2 + Math.floor(Math.random() * 3); // 2-4 containers high
          for (let h = 0; h < stackHeight; h++) {
            if (idx >= this.maxFiller) break;

            const y = 1.3 + (h * 2.6);
            // Slight jitter for lived-in look
            const jx = (Math.random() - 0.5) * 0.08;
            const jz = (Math.random() - 0.5) * 0.08;

            this.dummy.position.set(x + jx, y, z + jz);
            this.dummy.rotation.set(0, 0, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();

            this.meshFiller.setMatrixAt(idx, this.dummy.matrix);

            // Muted container color with slight lightness jitter
            const baseHex = mutedPalette[Math.floor(Math.random() * mutedPalette.length)];
            this.tempColor.setHex(baseHex);
            const jitter = (Math.random() - 0.5) * 0.08;
            this.tempColor.r = Math.min(1, Math.max(0, this.tempColor.r + jitter));
            this.tempColor.g = Math.min(1, Math.max(0, this.tempColor.g + jitter));
            this.tempColor.b = Math.min(1, Math.max(0, this.tempColor.b + jitter));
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

  // Populate or update tracked database containers
  updateTracked(containers, berths, ships) {
    const THREE = this.THREE;
    this.trackedContainers = containers || [];
    this.trackedMap.clear();

    const count = Math.min(this.trackedContainers.length, this.maxTracked);
    this.meshTracked.count = count;

    // Ship position helper map
    const shipLocMap = new Map();
    (ships || []).forEach(s => {
      shipLocMap.set(s.name, s);
    });

    for (let i = 0; i < count; i++) {
      const c = this.trackedContainers[i];
      this.trackedMap.set(c.id, i);

      // Compute physical 3D coordinate based on lifecycle stage (0-4)
      const pos = this.computeContainerPosition(c, i, shipLocMap);

      this.dummy.position.copy(pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.meshTracked.setMatrixAt(i, this.dummy.matrix);

      // Compute color based on current mode
      const color = this.getContainerColor(c);
      this.meshTracked.setColorAt(i, color);
    }

    this.meshTracked.instanceMatrix.needsUpdate = true;
    if (this.meshTracked.instanceColor) {
      this.meshTracked.instanceColor.needsUpdate = true;
    }
  }

  // Compute position based on lifecycle stage (0 = Ship, 1 = Quay, 2 = Yard, 3 = Dispatch, 4 = Delivered)
  computeContainerPosition(c, index, shipLocMap) {
    const THREE = this.THREE;
    const stage = c.stage;

    if (stage === 0) {
      // On Ship
      const ship = shipLocMap.get(c.ship_id);
      if (ship && ship.status === 'Docked' && ship.berth_id) {
        // Docked at berth (Berths B1-B4: X = 0, 80, 160, 240, Z = 15)
        const bIdx = parseInt(ship.berth_id.replace(/\D/g, '') || '1', 10) - 1;
        const bx = bIdx * 80 + 15;
        const bay = (index % 4) * 6.5;
        const tier = Math.floor((index % 8) / 4) * 2.6;
        return new THREE.Vector3(bx + bay - 10, 8.5 + tier, 28);
      } else {
        // Anchorage / Offshore waiting
        const bay = (index % 3) * 6.5;
        const tier = Math.floor((index % 6) / 3) * 2.6;
        return new THREE.Vector3(140 + bay, 8.5 + tier, 160);
      }
    } else if (stage === 1) {
      // Quay Apron (under crane buffer)
      const slot = index % 8;
      const bIdx = Math.floor(index / 8) % 4;
      const x = bIdx * 80 + 15 + (slot * 6.4);
      return new THREE.Vector3(x, 1.3, 12);
    } else if (stage === 2) {
      // Yard Stacks (assigned warehouse block)
      const whId = c.warehouse_id || 'WH-1';
      let bx = 20;
      if (whId === 'WH-2') bx = 55;
      if (whId === 'WH-3') bx = 90;
      if (whId === 'WH-4') bx = 125;

      const slot = index % 5;
      const row = Math.floor((index % 15) / 5);
      const tier = Math.floor(index / 15) * 2.6;
      return new THREE.Vector3(bx + (slot * 6.5), 1.3 + tier, -12 - (row * 3.2));
    } else if (stage === 3) {
      // In Transit / Loading on Rail or Truck
      const slot = index % 6;
      return new THREE.Vector3(40 + (slot * 14), 2.2, -68);
    } else {
      // Delivered (off terminal)
      return new THREE.Vector3(300 + (index * 7), 1.3, -90);
    }
  }

  getContainerColor(c) {
    if (this.colorMode === 'stage') {
      // Stage: 0 = Waiting (orange), 1 = Allocated (amber), 2 = Yard (cyan), 3 = In transit (blue), 4 = Delivered (slate)
      switch (c.stage) {
        case 0: return this.tempColor.setHex(0xff7a33);
        case 1: return this.tempColor.setHex(0xffb020);
        case 2: return this.tempColor.setHex(0x2bd4e8);
        case 3: return this.tempColor.setHex(0x2680eb);
        case 4: default: return this.tempColor.setHex(0x718096);
      }
    } else if (this.colorMode === 'cargo') {
      if (c.cargo_type === 'Reefer') return this.tempColor.setHex(0xe8f4f8); // Ice white
      if (c.cargo_type === 'Hazmat') return this.tempColor.setHex(0xff5722); // Hazard orange
      return this.tempColor.setHex(0x2b547e); // Steel blue
    } else if (this.colorMode === 'priority') {
      if (c.priority === 'High') return this.tempColor.setHex(0xff3b30);
      if (c.priority === 'Medium') return this.tempColor.setHex(0x2bd4e8);
      return this.tempColor.setHex(0x8a99a8);
    }
    return this.tempColor.setHex(0x2bd4e8);
  }

  setColorMode(mode) {
    this.colorMode = mode;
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
    this.meshTracked.dispose();
    this.meshFiller.dispose();
    this.selectionOutline.geometry.dispose();
  }
}
