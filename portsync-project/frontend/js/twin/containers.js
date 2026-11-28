/**
 * containers.js - High-Performance InstancedMesh Container Manager
 * Uses container geometry from frontend/models/Containers/ GLBs.
 * Supports setColorAt for live stage, cargo, and priority color modes.
 */

import { modelLibrary } from './modelLibrary.js';

export class ContainerManager {
  constructor(scene, assets, app) {
    this.scene = scene;
    this.assets = assets;
    this.app = app;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.berthSpacing = 85;

    this.maxTracked = 160;
    this.maxFiller = 800;

    this.colorMode = 'stage'; // 'stage', 'cargo', 'priority'
    this.trackedContainers = [];
    this.trackedMap = new Map();
    this.shipDeckInstances = new Map();
    this.shipSlotCounts = new Map();

    // Reusable math objects
    this.dummy = new this.THREE.Object3D();
    this.tempColor = new this.THREE.Color();

    this.readyPromise = this.initInstancedMeshes();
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

    // Build comprehensive ship map by both name and ID
    const shipLocMap = new Map();
    (ships || []).forEach(s => {
      if (s.name) shipLocMap.set(s.name, s);
      if (s.id) shipLocMap.set(s.id, s);
      if (s.ship_name) shipLocMap.set(s.ship_name, s);
      if (s.ship_id) shipLocMap.set(s.ship_id, s);
    });

    // Also include live fleet 3D ship objects if available
    if (this.app && this.app.fleet && this.app.fleet.ships) {
      for (const [id, sObj] of this.app.fleet.ships.entries()) {
        if (sObj.name) shipLocMap.set(sObj.name, sObj);
        if (sObj.id) shipLocMap.set(sObj.id, sObj);
      }
    }

    // Reset onboard container slot counter per ship
    this.shipSlotCounts = new Map();
    this.shipDeckInstances = new Map(); // shipId -> [Vector3 positions]

    for (let i = 0; i < count; i++) {
      const c = this.trackedContainers[i];
      this.trackedMap.set(c.id, i);

      const pos = this.computeContainerPosition(c, i, shipLocMap);

      if (pos.y < -100) {
        // Container hidden (offscreen / mid-transfer on truck bed / delivered)
        this.dummy.position.set(0, -500, 0);
        this.dummy.scale.set(0, 0, 0);
      } else {
        this.dummy.position.copy(pos);
        this.dummy.scale.set(1, 1, 1);
      }
      this.dummy.rotation.set(0, 0, 0);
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

  /**
   * Compute valid ship container slot strictly inside the vessel's deck bounding box.
   * Layout: bay (along X) x row (along Z) x tier (along Y).
   * Enforces hard clamp / assertion: zero containers may render outside the ship hull.
   */
  computeShipDeckSlot(ship, slotIndex, c) {
    const THREE = this.THREE;
    let shipCenter;
    if (ship.group && ship.group.position) {
      shipCenter = ship.group.position;
    } else if (ship.currentPos) {
      shipCenter = ship.currentPos;
    } else if (ship.status === 'Docked' && (ship.berth_id || ship.berth)) {
      const bIdx = parseInt(String(ship.berth_id || ship.berth).replace(/\D/g, '') || '1', 10) - 1;
      const bx = (bIdx + 0.5) * this.berthSpacing;
      const halfBeam = ship.halfBeam || 8.3;
      const shipZ = 20.0 + halfBeam + 1.2; // 1.2m fender gap outside quay edge at Z = 20
      shipCenter = new THREE.Vector3(bx, -0.2, shipZ);
    } else if (ship.x !== undefined && ship.z !== undefined) {
      shipCenter = new THREE.Vector3(ship.x, ship.y || -0.2, ship.z);
    } else {
      // Ship not localized in 3D scene; do not render floating in water
      return new THREE.Vector3(0, -500, 0);
    }

    // 1. Deck bounding box limits:
    // Vessel length = 76m along X, beam = 16.6m along Z.
    // Usable cargo hold deck spans X in [-18.0, +22.0] (ahead of bridge, before bow),
    // and Z in [-4.8, +4.8] (inside hull walls with safe coaming margin).
    const deckMinX = shipCenter.x - 18.0;
    const deckMaxX = shipCenter.x + 22.0;
    const deckMinZ = shipCenter.z - 4.8;
    const deckMaxZ = shipCenter.z + 4.8;

    // 2. Compute bay x row x tier slot accounting for hull narrowing:
    // - Bay 0 (stern, localX = -12): 2 rows (localZ = -1.3, +1.3)
    // - Bays 1, 2, 3 (midships parallel body, localX = -6, 0, +6): 3 rows (localZ = -2.6, 0, +2.6)
    // - Bay 4 (bow, localX = +12): 2 rows (localZ = -1.3, +1.3)
    // Total 13 slots per tier.
    const tier = Math.floor(slotIndex / 13);
    const subIdx = slotIndex % 13;

    let localX, localZ;
    if (subIdx < 2) {
      // Bay 0 (stern, 2 rows)
      localX = -12.0;
      localZ = (subIdx === 0) ? -1.3 : 1.3;
    } else if (subIdx < 11) {
      // Bays 1, 2, 3 (midships, 3 rows each = 9 slots)
      const midIdx = subIdx - 2;
      const bay = Math.floor(midIdx / 3); // 0, 1, 2 -> X: -6, 0, +6
      const row = midIdx % 3; // 0, 1, 2 -> Z: -2.6, 0, +2.6
      localX = -6.0 + (bay * 6.0);
      localZ = -2.6 + (row * 2.6);
    } else {
      // Bay 4 (bow, 2 rows = 2 slots)
      const bowIdx = subIdx - 11;
      localX = 12.0;
      localZ = (bowIdx === 0) ? -1.3 : 1.3;
    }

    const localY = 3.6 + 1.3 + (tier * 2.6); // Deck surface (3.6) + half container height (1.3)

    let slotX = shipCenter.x + localX;
    let slotY = shipCenter.y + localY;
    let slotZ = shipCenter.z + localZ;

    // 3. HARD CLAMP / ASSERT: If any slot corner falls outside deck bounds, clamp and warn
    // Container half-extents: hX = 3.03, hZ = 1.22, hY = 1.30 with 0.5m coaming margin
    const margin = 0.5;
    const safeMinX = deckMinX + 3.03 + margin;
    const safeMaxX = deckMaxX - 3.03 - margin;
    const safeMinZ = deckMinZ + 1.22 + margin;
    const safeMaxZ = deckMaxZ - 1.22 - margin;

    if (slotX < safeMinX || slotX > safeMaxX || slotZ < safeMinZ || slotZ > safeMaxZ) {
      console.warn(`[Container Clamped] Container ${c ? c.id : slotIndex} at (${slotX.toFixed(1)}, ${slotZ.toFixed(1)}) falls outside deck bounds of ${ship.name || ship.id} [X: ${deckMinX.toFixed(1)}..${deckMaxX.toFixed(1)}, Z: ${deckMinZ.toFixed(1)}..${deckMaxZ.toFixed(1)}]. Clamping inside deck footprint.`);
      slotX = Math.max(safeMinX, Math.min(safeMaxX, slotX));
      slotZ = Math.max(safeMinZ, Math.min(safeMaxZ, slotZ));
    }

    const finalPos = new THREE.Vector3(slotX, slotY, slotZ);

    // Record for verification audit
    const sId = ship.name || ship.id;
    if (!this.shipDeckInstances.has(sId)) {
      this.shipDeckInstances.set(sId, []);
    }
    this.shipDeckInstances.get(sId).push(finalPos);

    return finalPos;
  }

  computeContainerPosition(c, index, shipLocMap) {
    const THREE = this.THREE;
    const stage = c.stage;

    if (stage === 0) {
      // Stage 0: On Ship (Source of truth: loaded/onboard count)
      const ship = shipLocMap.get(c.ship_id);
      if (ship && ship.status !== 'Departed') {
        const shipKey = ship.name || ship.id || c.ship_id;
        const slotIdx = this.shipSlotCounts.get(shipKey) || 0;
        this.shipSlotCounts.set(shipKey, slotIdx + 1);
        return this.computeShipDeckSlot(ship, slotIdx, c);
      } else {
        // Ship not in active scene: hide container (NEVER render in empty water)
        return new THREE.Vector3(0, -500, 0);
      }
    } else if (stage === 1) {
      // Stage 1: Quay Apron under crane
      const slot = index % 6;
      const bIdx = Math.floor(index / 6) % 4;
      const x = (bIdx + 0.5) * this.berthSpacing + (slot * 6.4) - 16;
      return new THREE.Vector3(x, 1.3, 12);
    } else if (stage === 2) {
      // Stage 2: Yard Stacks in Warehouse block (base sits on ground y = 0)
      const whNum = parseInt(String(c.warehouse_id || 'WH-1').replace(/\D/g, '') || '1', 10) - 1;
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
