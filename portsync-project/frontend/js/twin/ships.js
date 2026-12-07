/**
 * ships.js - Dynamic Container Vessels with Wave Kinematics & Ambient Shipping Traffic
 * Berthed ships bob gently with waves (strictly capped amplitude <= 0.12m, pitch/roll <= 1.25 deg)
 * with fender clearance > 0 maintained in all frames.
 * Waiting ships drift smoothly offshore.
 * Includes AMBIENT_SHIPS = 2 decorative vessels sailing closed paths in open water.
 * Deck containers are child InstancedMeshes of ship groups, riding in lockstep with the deck.
 */

import { modelLibrary } from './modelLibrary.js';
import { getWaveHeight, getWaveSlope } from './water.js';
import { layout } from './layout.js';
import { getAnchorageSlotPos, obbIntersects2D, SHIP_SAFETY_MARGIN } from './scenarioEngine.js';

export const AMBIENT_SHIPS = 2; // Configurable constant: set to 0 to turn off ambient ships

export class ShipFleet {
  constructor(scene, assets, app) {
    this.scene = scene;
    this.assets = assets;
    this.app = app;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.berthSpacing = layout.berthSpacing;

    this.group = new this.THREE.Group();
    this.group.name = 'ship_fleet';
    this.scene.add(this.group);

    this.ships = new Map(); // id -> shipObject
    this.departingShips = []; // Vessels playing departure sail-out sequence
    this.ambientShips = []; // Ambient sailing ships
    this.isMonsoon = false;
    this.qualityTier = 'High';

    this.initHullMaterials();
    this.initAmbientTracks();
    this.ambientReadyPromise = this.initAmbientShips();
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

  initAmbientTracks() {
    const THREE = this.THREE;
    // Track 1: Outer shipping lane far offshore (Z: 310m to 420m, X: -140m to 520m)
    const track1Points = [
      new THREE.Vector3(-120, -0.2, 320),
      new THREE.Vector3(80, -0.2, 340),
      new THREE.Vector3(320, -0.2, 350),
      new THREE.Vector3(520, -0.2, 320),
      new THREE.Vector3(560, -0.2, 390),
      new THREE.Vector3(300, -0.2, 420),
      new THREE.Vector3(0, -0.2, 400),
      new THREE.Vector3(-140, -0.2, 360)
    ];
    this.track1 = new THREE.CatmullRomCurve3(track1Points, true, 'centripetal', 0.2);
    this.track1Length = this.track1.getLength();

    // Track 2: Mid-distance shipping lane (Z: 110m to 160m, X: -160m to 480m)
    // Safe distance: > 80m seaward of berthed ships (Z=30m), > 40m clear of waiting ships
    const track2Points = [
      new THREE.Vector3(-160, -0.2, 120),
      new THREE.Vector3(-40, -0.2, 130),
      new THREE.Vector3(120, -0.2, 115),
      new THREE.Vector3(320, -0.2, 120),
      new THREE.Vector3(480, -0.2, 135),
      new THREE.Vector3(440, -0.2, 160),
      new THREE.Vector3(220, -0.2, 150),
      new THREE.Vector3(-80, -0.2, 140)
    ];
    this.track2 = new THREE.CatmullRomCurve3(track2Points, true, 'centripetal', 0.2);
    this.track2Length = this.track2.getLength();
  }

  async initAmbientShips() {
    if (AMBIENT_SHIPS <= 0) return;

    const ambientConfigs = [
      {
        id: 'ambient_1',
        name: 'MV Horizon',
        track: this.track1,
        trackLength: this.track1Length,
        progress: 0.15,
        speed: 2.8 // ~5.5 knots
      },
      {
        id: 'ambient_2',
        name: 'MV Sea Voyager',
        track: this.track2,
        trackLength: this.track2Length,
        progress: 0.65,
        speed: 2.4 // ~4.8 knots
      }
    ];

    const countToSpawn = Math.min(AMBIENT_SHIPS, ambientConfigs.length);
    for (let i = 0; i < countToSpawn; i++) {
      const cfg = ambientConfigs[i];
      const shipObj = await this.createShipMesh({
        id: cfg.id,
        name: cfg.name,
        status: 'Sailing',
        isAmbient: true
      });

      shipObj.track = cfg.track;
      shipObj.trackLength = cfg.trackLength;
      shipObj.progress = cfg.progress;
      shipObj.speed = cfg.speed;
      shipObj.isAmbient = true;

      // Position along initial track waypoint
      const pt = cfg.track.getPointAt(cfg.progress);
      shipObj.group.position.copy(pt);
      shipObj.targetPos.copy(pt);
      shipObj.currentPos.copy(pt);

      this.populateAmbientCargo(shipObj, i);
      this.group.add(shipObj.group);
      this.ambientShips.push(shipObj);
    }
  }

  populateAmbientCargo(shipObj, seedIdx) {
    if (!shipObj || !shipObj.deckContainersMesh) return;
    const THREE = this.THREE;
    const dMesh = shipObj.deckContainersMesh;
    const bays = [-6.4, 0.0, 6.4, 12.8, 19.2];
    const rows = [-2.6, 0.0, 2.6];
    const deckY = (shipObj.deckY !== undefined) ? shipObj.deckY : 11.41;
    const palette = [0xff7a33, 0x14b8a6, 0x2680eb, 0xffb020, 0x2bd4e8];
    const targetCount = 20 + (seedIdx % 4); // ~67-77% of 30 slots
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let s = 0; s < targetCount; s++) {
      const tier = Math.floor(s / 15);
      const subIdx = s % 15;
      const localX = bays[Math.floor(subIdx / 3)];
      const localZ = rows[subIdx % 3];
      const localY = deckY + 1.30 + (tier * 2.59);
      dummy.position.set(localX, localY, localZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dMesh.setMatrixAt(s, dummy.matrix);
      col.setHex(palette[(s * 7 + seedIdx * 3) % palette.length]);
      dMesh.setColorAt(s, col);
    }
    dMesh.count = targetCount;
    dMesh.visible = true;
    dMesh.instanceMatrix.needsUpdate = true;
    if (dMesh.instanceColor) dMesh.instanceColor.needsUpdate = true;
    shipObj.onboardCount = targetCount;
    shipObj.draughtOffset = -0.10;
  }

  async createShipMesh(shipData) {
    const THREE = this.THREE;
    const shipGroup = new THREE.Group();
    shipGroup.name = `vessel_${shipData.id}`;

    // 1. Try separated Ship GLB from modelLibrary (normalized to length 76m parallel to quay)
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
      // Procedural container vessel fallback (length 75m, beam 18m, depth 9m)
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

    // Dynamic Vessel Nameplate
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

    // Stern wake mesh
    const wakeGeom = new THREE.PlaneGeometry(80, 26);
    wakeGeom.rotateX(-Math.PI / 2);
    const wake = new THREE.Mesh(wakeGeom, this.wakeMat);
    wake.position.set(-40, -0.4, 0);
    wake.visible = false;
    shipGroup.add(wake);

    // Measure hull half-beam excluding offshore wake
    const bBox = new THREE.Box3();
    shipGroup.children.forEach(child => {
      if (child !== wake) {
        bBox.expandByObject(child);
      }
    });
    const halfBeam = Math.max(Math.abs(bBox.min.z), Math.abs(bBox.max.z));
    const effectiveHalfBeam = (halfBeam > 0 && halfBeam < 12) ? halfBeam : (glbShip ? 8.3 : 9.0);
    shipData.halfBeam = effectiveHalfBeam;

    // 2. Child InstancedMesh for onboard containers (rides with ship deck in ship-local space)
    const { geometry, material } = await modelLibrary.getContainerGeometryAndMaterial();
    const deckContainersMesh = new THREE.InstancedMesh(geometry, material, 32);
    deckContainersMesh.name = `deck_containers_${shipData.id}`;
    const initCol = new THREE.Color(0xff7a33);
    for (let i = 0; i < 32; i++) {
      deckContainersMesh.setColorAt(i, initCol);
    }
    if (deckContainersMesh.instanceColor) {
      deckContainersMesh.instanceColor.needsUpdate = true;
    }
    deckContainersMesh.count = 0;
    deckContainersMesh.visible = false;
    deckContainersMesh.castShadow = true;
    deckContainersMesh.receiveShadow = true;
    deckContainersMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shipGroup.add(deckContainersMesh);

    const deckY = glbShip ? 11.41 : 4.5;

    return {
      id: shipData.id,
      name: vesselName,
      group: shipGroup,
      data: shipData,
      wake,
      deckContainersMesh,
      onboardCount: 0,
      capacity: shipData.capacity_teu || 24,
      draughtOffset: 0.55,
      currentPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      docked: false,
      bobOffset: Math.random() * Math.PI * 2,
      halfBeam: effectiveHalfBeam,
      deckY,
      isGLB: !!glbShip,
      isAmbient: !!shipData.isAmbient
    };
  }

  async updateFleet(shipsData, berthsData, vm) {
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

      s.id = shipId;
      s.name = s.name || s.ship_name || shipId;
      s.berth_id = s.berth_id || s.berth || null;

      if (s.status === 'Departed') {
        continue;
      }

      if (s.status === 'Docked') {
        if (berthsData && Array.isArray(berthsData)) {
          const b = berthsData.find(b => b.id === s.berth_id);
          if (b && b.status !== 'Occupied') {
            continue;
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
      const shipVm = vm && vm.perShip ? (vm.perShip[shipObj.name] || vm.perShip[shipId]) : null;
      const onboardCount = shipVm ? shipVm.total_onboard : ((s.container_count || 0) + (s.onboard_export_count || 0));
      const capacity = shipVm ? shipVm.capacity : (s.capacity_teu || 24);
      shipObj.onboardCount = onboardCount;
      shipObj.capacity = capacity;
      if (shipObj.deckContainersMesh && onboardCount === 0) {
        shipObj.deckContainersMesh.count = 0;
        shipObj.deckContainersMesh.visible = false;
      }
    }

    // 3. Start departure sequence for departed ships
    for (const [id, shipObj] of [...this.ships.entries()]) {
      if (!activeIds.has(id)) {
        this.startDepartureSequence(shipObj);
      }
    }
  }

  startDepartureSequence(shipObj) {
    if (!shipObj) return;
    const THREE = this.THREE;
    this.ships.delete(shipObj.id);

    shipObj.docked = false;
    shipObj.isDeparting = true;
    shipObj.departPhase = 'unberth';
    shipObj.departSpeed = 0.4;

    const berthId = (shipObj.data && (shipObj.data.berth_id || shipObj.data.berth)) || 'B1';
    if (this.app && this.app.cranes && this.app.cranes.onShipDeparting) {
      this.app.cranes.onShipDeparting(shipObj.id, berthId, shipObj);
    }
    if (this.app && this.app.vehicles && this.app.vehicles.releaseBerthExportTrucks) {
      this.app.vehicles.releaseBerthExportTrucks(berthId);
    }
    if (this.app && this.app.containers && this.app.containers.freeAllSlotsForShip) {
      this.app.containers.freeAllSlotsForShip(shipObj.name || shipObj.id);
    }

    const sx = shipObj.group.position.x;
    const sz = shipObj.group.position.z;
    const uz = Math.max(67.5, sz + 38.0);
    shipObj.departStartZ = sz;
    shipObj.departUnberthZ = uz;

    const sailPts = [
      new THREE.Vector3(sx, -0.2, uz),
      new THREE.Vector3(sx + 55, -0.2, 76),
      new THREE.Vector3(Math.max(sx + 130, 380), -0.2, 84),
      new THREE.Vector3(525, -0.2, 105),
      new THREE.Vector3(600, -0.2, 185),
      new THREE.Vector3(660, -0.2, 260)
    ];
    shipObj.departCurve = new THREE.CatmullRomCurve3(sailPts, false, 'centripetal', 0.2);
    shipObj.departCurveLength = shipObj.departCurve.getLength();
    shipObj.departProgress = 0;

    this.departingShips.push(shipObj);
  }

  disposeShipObject(shipObj) {
    if (!shipObj || !shipObj.group) return;
    this.group.remove(shipObj.group);
    if (shipObj.deckContainersMesh && typeof shipObj.deckContainersMesh.dispose === 'function') {
      shipObj.deckContainersMesh.dispose();
    }
    if (shipObj.wake && shipObj.wake.geometry) {
      shipObj.wake.geometry.dispose();
    }
    if (shipObj.cargoTagSprite && shipObj.cargoTagSprite.material) {
      if (shipObj.cargoTagSprite.material.map) shipObj.cargoTagSprite.material.map.dispose();
      shipObj.cargoTagSprite.material.dispose();
    }
    shipObj.group.traverse(c => {
      if (c.material && c.material.map && c.material.map.isCanvasTexture) {
        c.material.map.dispose();
        c.material.dispose();
        if (c.geometry) c.geometry.dispose();
      }
    });
  }

  calculateShipTargetPos(s) {
    const THREE = this.THREE;
    const status = s.status;

    if (s.anchoragePos && status !== 'Docked') {
      return new THREE.Vector3(s.anchoragePos.x, -0.2, s.anchoragePos.z);
    }
    if (status === 'Docked') {
      const berthId = s.berth_id || s.berth || 'B1';
      const bIdx = layout.berthIndexById(berthId);
      const bx = layout.berthCenterX(bIdx);

      // Dynamic seaward Z placement with safe fender gap
      const shipObj = this.ships.get(s.id || s.ship_id || s.name);
      let halfBeam = 8.3;
      if (shipObj && shipObj.halfBeam) {
        halfBeam = shipObj.halfBeam;
      } else if (s.halfBeam) {
        halfBeam = s.halfBeam;
      }
      const fenderMargin = 1.2; // 1.2m fender gap (nearest hull side at Z = 21.2m)
      const targetZ = 20.0 + halfBeam + fenderMargin;
      return new THREE.Vector3(bx, -0.2, targetZ);
    } else if (status === 'Waiting approval') {
      const hash = Math.abs(this.hashCode(s.name || s.id));
      const ax = 70 + (hash % 160);
      const az = 180 + ((hash >> 4) % 50);
      return new THREE.Vector3(ax, -0.2, az);
    } else if (status === 'Approaching') {
      const eta = Math.max(1, s.eta_min || s.eta || 10);
      const dist = Math.min(260, eta * 22);
      return new THREE.Vector3(260 + dist, -0.2, 220);
    } else {
      return new THREE.Vector3(-160, -0.2, 240);
    }
  }

  isHullClear(selfId, candX, candZ, candYaw, margin = SHIP_SAFETY_MARGIN) {
    const cand = { x: candX, z: candZ, yaw: candYaw };
    for (const [otherId, other] of this.ships.entries()) {
      if (otherId === selfId || !other.group) continue;
      const op = other.group.position;
      if (obbIntersects2D(cand, { x: op.x, z: op.z, yaw: other.group.rotation.y }, margin)) return false;
    }
    for (const dShip of this.departingShips) {
      if (dShip.id === selfId || !dShip.group) continue;
      const op = dShip.group.position;
      if (obbIntersects2D(cand, { x: op.x, z: op.z, yaw: dShip.group.rotation.y }, margin)) return false;
    }
    for (const aShip of this.ambientShips) {
      if (!aShip.group || !aShip.group.visible) continue;
      const op = aShip.group.position;
      if (obbIntersects2D(cand, { x: op.x, z: op.z, yaw: aShip.group.rotation.y }, margin)) return false;
    }
    return true;
  }

  update(dt, realTimeSec) {
    const THREE = this.THREE;
    const subSteps = Math.max(1, Math.min(8, Math.ceil(dt * 4)));
    const subDt = dt / subSteps;

    // 1. Update Database Fleet Vessels
    for (const shipObj of this.ships.values()) {
      const pos = shipObj.group.position;
      const tgt = shipObj.targetPos;

      const dist = pos.distanceTo(tgt);
      if (dist > 0.5) {
        const dirX = tgt.x - pos.x;
        const dirZ = tgt.z - pos.z;
        const targetAngle = (Math.abs(dirX) > 0.1 || Math.abs(dirZ) > 0.1) ? -Math.atan2(dirZ, dirX) : shipObj.group.rotation.y;
        let blocked = false;
        for (let st = 0; st < subSteps; st++) {
          const alpha = Math.min(1, subDt * 1.5);
          const nx = THREE.MathUtils.lerp(pos.x, tgt.x, alpha);
          const nz = THREE.MathUtils.lerp(pos.z, tgt.z, alpha);
          if (this.isHullClear(shipObj.id, nx, nz, targetAngle)) {
            pos.x = nx;
            pos.z = nz;
          } else {
            blocked = true;
            break;
          }
        }
        shipObj.isHolding = blocked;
        shipObj.wake.visible = !blocked;
        if (!blocked && (Math.abs(dirX) > 0.1 || Math.abs(dirZ) > 0.1)) {
          shipObj.group.rotation.y = targetAngle;
        }
      } else {
        shipObj.isHolding = false;
        shipObj.wake.visible = false;
        if (shipObj.docked) {
          shipObj.group.rotation.y = 0; // Strictly parallel to quay
        }
      }

      // Sample shared wave formula at ship coordinates
      const waveY = getWaveHeight(pos.x, pos.z, realTimeSec, this.isMonsoon);
      const { slopeX, slopeZ } = getWaveSlope(pos.x, pos.z, realTimeSec, this.isMonsoon);
      const waveOffset = waveY - (-1.20);
      const targetDraught = (shipObj.docked && (shipObj.onboardCount || 0) === 0) ? 0.55 : -0.10;
      shipObj.draughtOffset = THREE.MathUtils.lerp(
        shipObj.draughtOffset !== undefined ? shipObj.draughtOffset : targetDraught,
        targetDraught,
        Math.min(1, dt * 2.0)
      );

      if (shipObj.docked) {
        // Berthed ships: Capped amplitude (at most 15% container height = 0.38m; ~0.30m peak-to-peak)
        // Pitch/roll strictly capped under 1.5 degrees (0.026 rad; capped to <= 0.022 rad = 1.26 deg)
        // Position X and Z stay strictly unchanged; gap to quay edge strictly > 0 in every frame!
        pos.x = tgt.x;
        pos.z = tgt.z;

        const targetY = -0.20 + shipObj.draughtOffset + waveOffset * 0.28;
        const targetPitch = Math.max(-0.022, Math.min(0.022, -slopeZ * 0.45));
        const targetRoll = Math.max(-0.022, Math.min(0.022, slopeX * 0.45));

        pos.y = THREE.MathUtils.lerp(pos.y, targetY, Math.min(1, dt * 3.5));
        shipObj.group.rotation.x = THREE.MathUtils.lerp(shipObj.group.rotation.x, targetPitch, Math.min(1, dt * 3.0));
        shipObj.group.rotation.z = THREE.MathUtils.lerp(shipObj.group.rotation.z, targetRoll, Math.min(1, dt * 3.0));
      } else {
        // Offshore open sea waiting/inbound vessels: larger gentle wave bobbing & slow drift
        const targetY = -0.20 + waveOffset * 0.65;
        const targetPitch = Math.max(-0.045, Math.min(0.045, -slopeZ * 0.70));
        const targetRoll = Math.max(-0.045, Math.min(0.045, slopeX * 0.70));

        pos.y = THREE.MathUtils.lerp(pos.y, targetY, Math.min(1, dt * 2.5));
        shipObj.group.rotation.x = THREE.MathUtils.lerp(shipObj.group.rotation.x, targetPitch, Math.min(1, dt * 2.5));
        shipObj.group.rotation.z = THREE.MathUtils.lerp(shipObj.group.rotation.z, targetRoll, Math.min(1, dt * 2.5));
      }
    }

    // 1b. Update Departing Vessels (quay-normal unberth -> CatmullRomCurve3 sail-out -> dispose)
    for (let i = this.departingShips.length - 1; i >= 0; i--) {
      const dShip = this.departingShips[i];
      const pos = dShip.group.position;
      dShip.wake.visible = true;

      if (dShip.departPhase === 'unberth') {
        dShip.departSpeed = Math.min(3.4, dShip.departSpeed + dt * 1.8);
        pos.z += dShip.departSpeed * dt;
        dShip.group.rotation.y = THREE.MathUtils.lerp(dShip.group.rotation.y, 0, Math.min(1, dt * 3.0));
        if (pos.z >= dShip.departUnberthZ) {
          dShip.departPhase = 'sailout';
          dShip.departProgress = 0;
        }
      } else {
        dShip.departSpeed = Math.min(3.8, dShip.departSpeed + dt * 1.2);
        dShip.departProgress += (dShip.departSpeed * dt) / dShip.departCurveLength;
        if (dShip.departProgress >= 1.0) {
          this.disposeShipObject(dShip);
          this.departingShips.splice(i, 1);
          continue;
        }
        const pt = dShip.departCurve.getPointAt(dShip.departProgress);
        const tangent = dShip.departCurve.getTangentAt(dShip.departProgress);
        pos.x = pt.x;
        pos.z = pt.z;
        if (tangent) {
          const targetYaw = -Math.atan2(tangent.z, tangent.x);
          let diff = targetYaw - dShip.group.rotation.y;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          dShip.group.rotation.y += diff * Math.min(1, dt * 2.5);
        }
      }

      const waveY = getWaveHeight(pos.x, pos.z, realTimeSec, this.isMonsoon);
      const { slopeX, slopeZ } = getWaveSlope(pos.x, pos.z, realTimeSec, this.isMonsoon);
      const waveOffset = waveY - (-1.20);
      const targetY = -0.20 + waveOffset * 0.55;
      const targetPitch = Math.max(-0.04, Math.min(0.04, -slopeZ * 0.60));
      const targetRoll = Math.max(-0.04, Math.min(0.04, slopeX * 0.60));
      pos.y = THREE.MathUtils.lerp(pos.y, targetY, Math.min(1, dt * 2.5));
      dShip.group.rotation.x = THREE.MathUtils.lerp(dShip.group.rotation.x, targetPitch, Math.min(1, dt * 2.5));
      dShip.group.rotation.z = THREE.MathUtils.lerp(dShip.group.rotation.z, targetRoll, Math.min(1, dt * 2.5));
    }

    // 2. Update Ambient Sailing Ships in Open Water
    const activeAmbientCount = (this.qualityTier === 'Low') ? Math.min(1, this.ambientShips.length) : this.ambientShips.length;
    for (let i = 0; i < this.ambientShips.length; i++) {
      const ambShip = this.ambientShips[i];
      if (i >= activeAmbientCount) {
        ambShip.group.visible = false;
        continue;
      }
      ambShip.group.visible = true;

      // Advance along closed CatmullRomCurve3 track only if clear of other ships
      const deltaProgress = (ambShip.speed * dt) / ambShip.trackLength;
      const nextProgress = (ambShip.progress + deltaProgress) % 1.0;
      const pt = ambShip.track.getPointAt(nextProgress);
      const tangent = ambShip.track.getTangentAt(nextProgress);
      const nextYaw = tangent ? -Math.atan2(tangent.z, tangent.x) : ambShip.group.rotation.y;

      let ambBlocked = false;
      for (const other of this.ships.values()) {
        if (!other.group) continue;
        if (obbIntersects2D({ x: pt.x, z: pt.z, yaw: nextYaw }, { x: other.group.position.x, z: other.group.position.z, yaw: other.group.rotation.y }, SHIP_SAFETY_MARGIN)) {
          ambBlocked = true;
          break;
        }
      }
      if (ambBlocked) {
        ambShip.wake.visible = false;
        continue;
      }

      ambShip.progress = nextProgress;
      ambShip.group.position.x = pt.x;
      ambShip.group.position.z = pt.z;

      // Heading: yaw follows tangent on XZ plane only, smoothed
      if (tangent) {
        const targetYaw = -Math.atan2(tangent.z, tangent.x);
        ambShip.group.rotation.y = THREE.MathUtils.lerp(ambShip.group.rotation.y, targetYaw, Math.min(1, dt * 2.0));
      }

      // Wave pitch & roll from wave slope
      const waveY = getWaveHeight(pt.x, pt.z, realTimeSec, this.isMonsoon);
      const { slopeX, slopeZ } = getWaveSlope(pt.x, pt.z, realTimeSec, this.isMonsoon);
      const waveOffset = waveY - (-1.20);

      const targetY = -0.20 + waveOffset * 0.65;
      const targetPitch = Math.max(-0.045, Math.min(0.045, -slopeZ * 0.65));
      const targetRoll = Math.max(-0.045, Math.min(0.045, slopeX * 0.65));

      ambShip.group.position.y = THREE.MathUtils.lerp(ambShip.group.position.y, targetY, Math.min(1, dt * 2.5));
      ambShip.group.rotation.x = THREE.MathUtils.lerp(ambShip.group.rotation.x, targetPitch, Math.min(1, dt * 2.5));
      ambShip.group.rotation.z = THREE.MathUtils.lerp(ambShip.group.rotation.z, targetRoll, Math.min(1, dt * 2.5));

      ambShip.wake.visible = true;
    }
  }

  setMonsoon(isMonsoon) {
    this.isMonsoon = !!isMonsoon;
  }

  setQualityTier(tier) {
    this.qualityTier = tier;
  }

  getShipByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('vessel_')) {
        const id = curr.name.replace('vessel_', '');
        // Check ambient ships
        const amb = this.ambientShips.find(a => a.id === id);
        if (amb) {
          return {
            id: amb.id,
            name: amb.name,
            status: 'Underway',
            isAmbient: true,
            hoverLabel: 'Ambient vessel'
          };
        }
        const obj = this.ships.get(id);
        if (!obj) return null;
        return {
          ...obj.data,
          onboard_count: obj.onboardCount || 0,
          capacity_teu: obj.capacity || 24
        };
      }
      curr = curr.parent;
    }
    return null;
  }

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
    const allShips = [...this.ships.values(), ...this.departingShips, ...this.ambientShips];
    allShips.forEach(s => {
      if (s.group) {
        s.group.traverse(c => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) {
            if (Array.isArray(c.material)) c.material.forEach(m => m.dispose());
            else c.material.dispose();
          }
        });
      }
    });
    this.ships.clear();
    this.departingShips = [];
    this.ambientShips = [];
  }
}
