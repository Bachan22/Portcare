/**
 * containers.js - High-Performance InstancedMesh Container Manager
 * Uses container geometry from frontend/models/Containers/ GLBs.
 * Supports setColorAt for live stage, cargo, and priority color modes.
 * Features stable slot assignment per ship and transfer event emission.
 */

import { modelLibrary } from './modelLibrary.js';
import { layout } from './layout.js';

export class ContainerManager {
  constructor(scene, assets, app) {
    this.scene = scene;
    this.assets = assets;
    this.app = app;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);

    this.maxTracked = 160;

    this.colorMode = 'stage'; // 'stage', 'cargo', 'priority'
    this.trackedContainers = [];
    this.trackedMap = new Map();
    this.shipDeckInstances = new Map();

    // Stable slot assignment: shipKey -> Map(containerId, slotIndex)
    this.shipSlotAssignments = new Map();
    this.shipSlotOccupancy = new Map();

    // Previous stages for diffing and event emission
    this.previousStages = new Map();
    this.previousExportStages = new Map();
    this.pendingExportLoadIds = new Set();
    this.completedExportLoadIds = new Set();
    this.isFirstLoad = true;
    this.suppressNextAnimation = false;
    this.carriedContainers = new Set(); // Containers currently held by crane spreader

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
    const defaultCol = new THREE.Color(0x2bd4e8);
    for (let i = 0; i < this.maxTracked; i++) {
      this.meshTracked.setColorAt(i, defaultCol);
    }
    if (this.meshTracked.instanceColor) {
      this.meshTracked.instanceColor.needsUpdate = true;
    }
    this.meshTracked.castShadow = true;
    this.meshTracked.receiveShadow = true;
    this.meshTracked.name = 'containers_tracked';
    this.meshTracked.count = 0;
    this.scene.add(this.meshTracked);

    // 2. Selection outline
    const wireGeom = new THREE.BoxGeometry(6.4, 2.8, 2.6);
    this.selectionOutline = new THREE.Mesh(wireGeom, this.assets.materials.trackedGlow);
    this.selectionOutline.visible = false;
    this.scene.add(this.selectionOutline);
  }

  /**
   * Stable slot assignment: gets existing assigned slot or assigns lowest available slot (tier 0 first).
   * A slot is freed ONLY when that container leaves the ship. Zero re-packing.
   */
  getAssignedSlot(shipKey, containerId) {
    if (!this.shipSlotAssignments.has(shipKey)) {
      this.shipSlotAssignments.set(shipKey, new Map());
      this.shipSlotOccupancy.set(shipKey, new Set());
    }
    const assignments = this.shipSlotAssignments.get(shipKey);
    const occupied = this.shipSlotOccupancy.get(shipKey);

    if (assignments.has(containerId)) {
      return assignments.get(containerId);
    }

    // Find lowest free slot index (tier 0: 0..14, then tier 1: 15..29)
    let slotIndex = -1;
    for (let i = 0; i < 30; i++) {
      if (!occupied.has(i)) {
        slotIndex = i;
        break;
      }
    }
    if (slotIndex === -1) slotIndex = 0; // Fallback if full

    occupied.add(slotIndex);
    assignments.set(containerId, slotIndex);
    return slotIndex;
  }

  freeAssignedSlot(shipKey, containerId) {
    if (this.shipSlotAssignments.has(shipKey)) {
      const assignments = this.shipSlotAssignments.get(shipKey);
      const occupied = this.shipSlotOccupancy.get(shipKey);
      if (assignments.has(containerId)) {
        const slot = assignments.get(containerId);
        occupied.delete(slot);
        assignments.delete(containerId);
      }
    }
  }

  setContainerCarried(containerId, isCarried) {
    if (isCarried) {
      this.carriedContainers.add(containerId);
    } else {
      this.carriedContainers.delete(containerId);
    }
    // Refresh visual state
    if (this.trackedContainers.length > 0) {
      this.updateTracked(this.trackedContainers, null, null);
    }
  }

  markExportTransferPending(containerId) {
    if (!containerId || this.completedExportLoadIds.has(containerId)) return;
    this.pendingExportLoadIds.add(containerId);
    this.carriedContainers.add(containerId);
  }

  completeExportLoad(containerId, optionalShipObj) {
    if (!containerId) return;
    this.pendingExportLoadIds.delete(containerId);
    this.carriedContainers.delete(containerId);
    this.completedExportLoadIds.add(containerId);

    if (optionalShipObj && optionalShipObj.deckContainersMesh) {
      const c = this.trackedContainers.find(x => x.id === containerId) || { id: containerId, stage: 0, direction: 'export', export_stage: 'export_on_vessel' };
      const shipKey = optionalShipObj.name || optionalShipObj.id;
      const slotIdx = this.getAssignedSlot(shipKey, containerId);
      this.computeShipDeckSlot(optionalShipObj, slotIdx, c);
      optionalShipObj.deckContainersMesh.instanceMatrix.needsUpdate = true;
      if (optionalShipObj.deckContainersMesh.instanceColor) {
        optionalShipObj.deckContainersMesh.instanceColor.needsUpdate = true;
      }
      return;
    }

    if (this.trackedContainers.length > 0) {
      this.updateTracked(this.trackedContainers, null, null);
    }
  }

  cancelExportLoad(containerId) {
    if (!containerId) return;
    this.pendingExportLoadIds.delete(containerId);
    this.carriedContainers.delete(containerId);
    if (this.trackedContainers.length > 0) {
      this.updateTracked(this.trackedContainers, null, null);
    }
  }

  freeAllSlotsForShip(shipKey) {
    if (!shipKey) return;
    this.shipSlotAssignments.delete(shipKey);
    this.shipSlotOccupancy.delete(shipKey);
  }

  clearPendingForShip(vesselId) {
    if (!vesselId) return;
    for (const c of this.trackedContainers) {
      if (c.direction === 'export' && (c.booked_vessel_id === vesselId || c.ship_id === vesselId)) {
        this.pendingExportLoadIds.delete(c.id);
        this.carriedContainers.delete(c.id);
        if (c.export_stage === 'export_on_vessel') {
          this.completedExportLoadIds.add(c.id);
        }
      }
    }
  }

  clearAllPending() {
    this.pendingExportLoadIds.clear();
    this.carriedContainers.clear();
  }

  reconcileWithViewModel(vm, options = {}) {
    if (!vm || !vm.perShip || !this.app || !this.app.fleet || !this.app.fleet.ships) return;
    let corrected = false;
    for (const sObj of this.app.fleet.ships.values()) {
      if (!sObj.docked) continue;
      const info = vm.perShip[sObj.name] || vm.perShip[sObj.id];
      if (!info || !sObj.deckContainersMesh) continue;
      const expected = info.total_onboard;
      const actual = sObj.deckContainersMesh.count;
      // Count containers for this ship currently mid-air or queued on spreader
      const inFlight = this.trackedContainers.filter(c => {
        if (!this.carriedContainers.has(c.id)) return false;
        const vRef = c.direction === 'export' ? (c.booked_vessel_id || c.ship_id) : (c.ship_id || c.ship);
        return vRef === sObj.name || vRef === sObj.id;
      }).length;
      if (options.directPlace && inFlight > 0) {
        this.clearPendingForShip(sObj.name);
        corrected = true;
      } else if (actual + inFlight !== expected) {
        console.warn(`[Twin Reconcile] ${sObj.name}: visible=${actual} (inFlight=${inFlight}) vs app=${expected}; correcting directly.`);
        this.clearPendingForShip(sObj.name);
        for (const c of this.trackedContainers) {
          if (c.direction === 'export' && (c.booked_vessel_id === sObj.name || c.ship_id === sObj.name) && c.export_stage === 'export_on_vessel') {
            this.completedExportLoadIds.add(c.id);
          }
        }
        corrected = true;
      }
      if (expected === 0 && inFlight === 0) {
        this.freeAllSlotsForShip(sObj.name);
        sObj.deckContainersMesh.count = 0;
        sObj.deckContainersMesh.visible = false;
      }
    }
    if (corrected) {
      this.suppressNextAnimation = true;
      this.updateTracked(this.trackedContainers, null, null);
    }
  }

  updateTracked(containers, berths, ships) {
    if (!this.meshTracked) return;

    if (containers) this.trackedContainers = containers;
    this.trackedMap.clear();

    const count = Math.min(this.trackedContainers.length, this.maxTracked);
    this.meshTracked.count = count;

    // Build comprehensive ship map by name and ID
    const shipLocMap = new Map();
    (ships || []).forEach(s => {
      if (s.name) shipLocMap.set(s.name, s);
      if (s.id) shipLocMap.set(s.id, s);
      if (s.ship_name) shipLocMap.set(s.ship_name, s);
      if (s.ship_id) shipLocMap.set(s.ship_id, s);
    });

    if (this.app && this.app.fleet && this.app.fleet.ships) {
      for (const [id, sObj] of this.app.fleet.ships.entries()) {
        if (sObj.name) shipLocMap.set(sObj.name, sObj);
        if (sObj.id) shipLocMap.set(sObj.id, sObj);
      }
    }

    this.shipDeckInstances.clear();

    // Reset deck containers count on all active fleet vessels
    if (this.app && this.app.fleet && this.app.fleet.ships) {
      for (const sObj of this.app.fleet.ships.values()) {
        if (sObj.deckContainersMesh) {
          sObj.deckContainersMesh.count = 0;
          sObj.deckContainersMesh.visible = false;
          if (!sObj.deckContainersMesh.userData) sObj.deckContainersMesh.userData = {};
          sObj.deckContainersMesh.userData.containers = [];
        }
      }
    }

    // Stage diffing and Transfer Event emission (Requirement D)
    const skipAnim = this.isFirstLoad || this.suppressNextAnimation;
    this.suppressNextAnimation = false;
    if (!skipAnim && this.app && this.app.cranes) {
      for (const c of this.trackedContainers) {
        if (c.direction === 'export') {
          const prevExp = this.previousExportStages.get(c.id);
          if (prevExp !== undefined && prevExp !== 'export_on_vessel' && c.export_stage === 'export_on_vessel') {
            if (!this.completedExportLoadIds.has(c.id) && !this.pendingExportLoadIds.has(c.id)) {
              const vesselRef = c.booked_vessel_id || c.ship_id;
              const ship = shipLocMap.get(vesselRef);
              const shipKey = ship ? (ship.name || ship.id || vesselRef) : vesselRef;
              const berthId = ship ? (ship.data && (ship.data.berth_id || ship.data.berth) || ship.berth_id || ship.berth || 'B1') : 'B1';
              const slotIndex = this.getAssignedSlot(shipKey, c.id);
              this.markExportTransferPending(c.id);
              this.app.cranes.queueExportTransfer({
                type: 'LOAD',
                direction: 'export',
                containerId: c.id,
                containerData: c,
                vesselId: vesselRef,
                shipId: vesselRef,
                shipObj: ship,
                berthId,
                slotIndex,
                from: 'TRUCK',
                to: 'SHIP',
                truckId: c.truck_id || null
              });
            }
          }
          continue;
        }

        const prevStage = this.previousStages.get(c.id);
        if (prevStage !== undefined && prevStage !== c.stage) {
          const ship = shipLocMap.get(c.ship_id);
          const shipKey = ship ? (ship.name || ship.id || c.ship_id) : c.ship_id;
          const berthId = ship ? (ship.data && (ship.data.berth_id || ship.data.berth) || ship.berth_id || ship.berth || 'B1') : 'B1';
          const slotIndex = this.shipSlotAssignments.has(shipKey) ? (this.shipSlotAssignments.get(shipKey).get(c.id) || 0) : 0;

          if (prevStage === 0 && c.stage === 1) {
            // DISCHARGE: Ship to Truck / Apron
            this.app.cranes.queueTransfer({
              type: 'DISCHARGE',
              containerId: c.id,
              containerData: c,
              shipId: c.ship_id,
              shipObj: ship,
              berthId,
              slotIndex,
              from: 'SHIP',
              to: 'TRUCK',
              truckId: c.truck_id || null
            });
          } else if (prevStage === 1 && c.stage === 0) {
            // LOAD: Truck / Apron to Ship
            this.app.cranes.queueTransfer({
              type: 'LOAD',
              containerId: c.id,
              containerData: c,
              shipId: c.ship_id,
              shipObj: ship,
              berthId,
              slotIndex,
              from: 'TRUCK',
              to: 'SHIP',
              truckId: c.truck_id || null
            });
          }
        }
      }
    } else if (skipAnim) {
      // On first load or reconcile, place existing onboard export cargo directly in slots with no animation
      for (const c of this.trackedContainers) {
        if (c.direction === 'export' && c.export_stage === 'export_on_vessel') {
          this.completedExportLoadIds.add(c.id);
        }
      }
    }

    // Update previous stages map and cleanup vacated slots
    for (const c of this.trackedContainers) {
      this.previousStages.set(c.id, c.stage);
      if (c.direction === 'export') {
        this.previousExportStages.set(c.id, c.export_stage);
      }
      const isOnShip = c.direction === 'export' ? (c.export_stage === 'export_on_vessel') : (c.stage === 0);
      if (!isOnShip) {
        for (const [shipKey, assignments] of this.shipSlotAssignments.entries()) {
          if (assignments.has(c.id)) {
            this.freeAssignedSlot(shipKey, c.id);
          }
        }
      }
    }
    this.isFirstLoad = false;

    // Render tracked containers in appropriate locations
    for (let i = 0; i < count; i++) {
      const c = this.trackedContainers[i];
      this.trackedMap.set(c.id, i);

      const pos = this.computeContainerPosition(c, i, shipLocMap);

      if (pos.y < -100 || this.carriedContainers.has(c.id)) {
        // Container hidden (mid-transfer on spreader / carried on truck bed / delivered / rendered in ship local deck)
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

    // Flush updates to ship-local deck containers (and fallback decorative/count load for non-docked ships)
    if (this.app && this.app.fleet && this.app.fleet.ships) {
      for (const sObj of this.app.fleet.ships.values()) {
        const dMesh = sObj.deckContainersMesh;
        if (!dMesh) continue;
        // Non-docked ships (Waiting approval / Approaching) must never look bare if they have cargo_count
        if (!sObj.docked && dMesh.count === 0) {
          const fallbackCnt = Math.min(30, (sObj.data && sObj.data.container_count) || sObj.onboardCount || 6);
          for (let k = 0; k < fallbackCnt; k++) {
            this.computeShipDeckSlot(sObj, k, { id: `${sObj.id}-F-${k}`, stage: 0, direction: 'import', cargo_type: (sObj.data && sObj.data.cargo_type) || 'General', priority: (sObj.data && sObj.data.priority) || 'Medium' });
          }
        }
        if (dMesh.count > 0) {
          dMesh.visible = true;
          dMesh.instanceMatrix.needsUpdate = true;
          if (dMesh.instanceColor) {
            dMesh.instanceColor.needsUpdate = true;
          }
        } else {
          dMesh.visible = false;
        }
      }
    }
  }

  /**
   * Compute valid ship container slot strictly inside the vessel's usable deck cargo area.
   * Layout: 5 bays (along X: -6.4, 0.0, 6.4, 12.8, 19.2m) x 3 rows (along Z: -2.6, 0.0, 2.6m) x 2 tiers.
   * Usable area: length = 31.66m (X: -9.43 to +22.23m), width = 7.64m (Z: -3.82 to +3.82m).
   */
  computeShipDeckSlot(ship, slotIndex, c) {
    const THREE = this.THREE;
    const maxSlots = 30; // 5 bays * 3 rows * 2 tiers

    if (slotIndex >= maxSlots) {
      console.warn(`[Ship Cargo] Vessel ${ship.name || ship.id} cargo count exceeded deck capacity (${slotIndex} >= ${maxSlots}). Dropping container ${c ? c.id : slotIndex}.`);
      return new THREE.Vector3(0, -500, 0);
    }

    const tier = Math.floor(slotIndex / 15);
    const subIdx = slotIndex % 15;
    const bayIdx = Math.floor(subIdx / 3); // 0..4
    const rowIdx = subIdx % 3; // 0..2

    const bays = [-6.4, 0.0, 6.4, 12.8, 19.2];
    const rows = [-2.6, 0.0, 2.6];

    const localX = bays[bayIdx];
    const localZ = rows[rowIdx];
    const deckY = (ship.deckY !== undefined) ? ship.deckY : 11.41;
    const localY = deckY + 1.30 + (tier * 2.59); // Deck surface + half container height + tier offset

    // If container is currently held by crane spreader, do not render on ship deck
    const isCarried = c && this.carriedContainers.has(c.id);

    // If ship has child deckContainersMesh, place directly into ship's local coordinate space
    if (ship.deckContainersMesh && !isCarried) {
      const instIdx = ship.deckContainersMesh.count;
      if (instIdx < 32) {
        this.dummy.position.set(localX, localY, localZ);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        ship.deckContainersMesh.setMatrixAt(instIdx, this.dummy.matrix);

        const col = this.getContainerColor(c);
        ship.deckContainersMesh.setColorAt(instIdx, col);
        ship.deckContainersMesh.count = instIdx + 1;
        ship.deckContainersMesh.visible = true;

        if (!ship.deckContainersMesh.userData) ship.deckContainersMesh.userData = {};
        if (!ship.deckContainersMesh.userData.containers) ship.deckContainersMesh.userData.containers = [];
        ship.deckContainersMesh.userData.containers.push(c);
      }
    }

    // Compute exact world position for verification audit and crane tracking
    let worldPos;
    if (ship.group) {
      this.dummy.position.set(localX, localY, localZ);
      this.dummy.updateMatrix();
      worldPos = this.dummy.position.clone().applyMatrix4(ship.group.matrixWorld);
    } else {
      const shipCenter = layout.getShipCenter(ship);
      worldPos = new THREE.Vector3(shipCenter.x + localX, shipCenter.y + localY, shipCenter.z + localZ);
    }

    const sId = ship.name || ship.id;
    if (!this.shipDeckInstances.has(sId)) {
      this.shipDeckInstances.set(sId, []);
    }
    this.shipDeckInstances.get(sId).push(worldPos);

    if (ship.deckContainersMesh || isCarried) {
      return new THREE.Vector3(0, -500, 0);
    }

    return worldPos;
  }

  computeContainerPosition(c, index, shipLocMap) {
    const THREE = this.THREE;

    if (c.direction === 'export') {
      const expStage = c.export_stage || 'export_in_yard';
      if (expStage === 'export_on_vessel') {
        const vesselRef = c.booked_vessel_id || c.ship_id;
        const ship = shipLocMap.get(vesselRef);
        if (ship && ship.status !== 'Departed') {
          const shipKey = ship.name || ship.id || vesselRef;
          const slotIdx = this.getAssignedSlot(shipKey, c.id);
          return this.computeShipDeckSlot(ship, slotIdx, c);
        }
        return new THREE.Vector3(0, -500, 0);
      }
      if (expStage === 'export_in_yard') {
        const whNum = layout.berthIndexById(c.warehouse_id || 'WH-1');
        const bx = layout.berthCenterX(whNum);
        const slot = index % 4;
        const row = Math.floor((index % 12) / 4);
        const tier = Math.floor(index / 12) * 2.6;
        return new THREE.Vector3(bx + (slot * 6.5) - 8, 1.3 + tier, -20 - (row * 3.4));
      }
      // export_at_dock (on truck/spreader) or exported (left port)
      return new THREE.Vector3(0, -500, 0);
    }

    const stage = c.stage;

    if (stage === 0) {
      // Stage 0: On Ship (Source of truth: loaded/onboard count)
      const ship = shipLocMap.get(c.ship_id);
      if (ship && ship.status !== 'Departed') {
        const shipKey = ship.name || ship.id || c.ship_id;
        const slotIdx = this.getAssignedSlot(shipKey, c.id);
        return this.computeShipDeckSlot(ship, slotIdx, c);
      } else {
        return new THREE.Vector3(0, -500, 0);
      }
    } else if (stage === 1) {
      // Stage 1: Quay Apron under crane
      const slot = index % 6;
      const bIdx = layout.berthIndexById(c.berth_id || c.berth || (Math.floor(index / 6) % layout.getBerthCount()));
      const x = layout.berthCenterX(bIdx) + (slot * 6.4) - 16;
      return new THREE.Vector3(x, 1.3, 12);
    } else if (stage === 2) {
      // Stage 2: Yard Stacks in Warehouse block
      const whNum = layout.berthIndexById(c.warehouse_id || 'WH-1');
      const bx = layout.berthCenterX(whNum);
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
      if (c.direction === 'export') {
        return this.tempColor.setHex(0x14b8a6); // Distinct teal for export cargo
      }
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

    if (this.app && this.app.fleet && this.app.fleet.ships) {
      for (const sObj of this.app.fleet.ships.values()) {
        const dMesh = sObj.deckContainersMesh;
        if (dMesh && dMesh.userData && dMesh.userData.containers) {
          dMesh.userData.containers.forEach((c, idx) => {
            const color = this.getContainerColor(c);
            dMesh.setColorAt(idx, color);
          });
          if (dMesh.instanceColor) dMesh.instanceColor.needsUpdate = true;
        }
      }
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
    this.scene.remove(this.selectionOutline);
    if (this.meshTracked) this.meshTracked.dispose();
    if (this.selectionOutline) this.selectionOutline.geometry.dispose();
  }
}
