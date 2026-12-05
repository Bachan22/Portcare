/**
 * vehicles.js - Real 1:1 Terminal Haulers & Kinematic State Machine
 * Mirrors live database vehicles 1:1 (TRK-101 through TRK-108).
 * Proportional uniform scaling (never "pancake"), realistic speeds (20-30 km/h yard,
 * 5-10 km/h quay), smooth acceleration, slow cornering, queueing anti-collision,
 * and 5-stage container delivery lifecycle (idle -> allocated -> loaded -> delivering -> done).
 */

import { modelLibrary } from './modelLibrary.js';
import { layout } from './layout.js';

export class VehicleFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.berthSpacing = layout.berthSpacing;

    this.group = new this.THREE.Group();
    this.group.name = 'vehicle_fleet';
    this.scene.add(this.group);

    this.trucks = new Map(); // id -> truckObject (1:1 with database)
    this.reachStackers = [];
    this.speedMultiplier = 1.0;
    this.isFuelShortage = false;
    this.isMonsoon = false;

    this.initRoadSplines();
    this.initMaterials();
    this.ensureNoTrucksBadge();
  }

  initMaterials() {
    const THREE = this.THREE;
    this.cabMat = new THREE.MeshLambertMaterial({ color: 0xff6a1f });
    this.chassisMat = new THREE.MeshLambertMaterial({ color: 0x1f2933 });
    this.wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.beaconActiveMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    this.beaconMaintMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    this.stackerMat = new THREE.MeshLambertMaterial({ color: 0xf1c40f }); // High-vis yellow

    // Container cargo materials for truck beds
    this.cargoMaterials = {
      General: new THREE.MeshLambertMaterial({ color: 0x134e4a }),
      Reefer: new THREE.MeshLambertMaterial({ color: 0x0284c7 }),
      Hazardous: new THREE.MeshLambertMaterial({ color: 0xd97706 }),
      Chemical: new THREE.MeshLambertMaterial({ color: 0xb45309 })
    };
  }

  ensureNoTrucksBadge() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    let badge = document.getElementById('twin-no-trucks-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'twin-no-trucks-badge';
      badge.textContent = 'No trucks allocated';
      badge.style.cssText = `
        position: absolute; bottom: 48px; left: 16px; z-index: 25;
        background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(239, 68, 68, 0.5);
        color: #fca5a5; padding: 6px 14px; border-radius: 6px; font-size: 12px;
        font-family: 'IBM Plex Sans', sans-serif; font-weight: 500; display: none;
        box-shadow: 0 4px 12px rgba(0,0,0,0.4); pointer-events: none;
      `;
      const container = document.getElementById('tw') || document.body;
      container.appendChild(badge);
    }
    this.noTrucksBadge = badge;
  }

  /**
   * Build smooth CatmullRomCurve3 road paths on the connected road ribbons.
   * Path elevations strictly uniform at y = 0.08.
   */
  initRoadSplines(dockCount = layout.getBerthCount(), berthSpacing = layout.berthSpacing) {
    const THREE = this.THREE;
    this.berthSpacing = layout.berthSpacing;
    this.roadCurves = [];
    const totalQuayLength = layout.totalQuayLength();

    for (let d = 0; d < dockCount; d++) {
      const bx = layout.berthCenterX(d);

      // Closed loop for Berth d:
      // Gate (X=-35, Z=-45) -> West connector (X=-25) -> Yard road (Z=-30) ->
      // Berth d cross lane (X=bx) -> Quay crane stop (X=bx, Z=6) -> Outbound Quay road ->
      // East perimeter (X=total+25) -> Rail road (Z=-65) -> West connector -> Return
      const waypoints = [
        new THREE.Vector3(-35, 0.08, -45),                    // 0: Gate Approach
        new THREE.Vector3(-25, 0.08, -45),                    // 1: West Connector Entry
        new THREE.Vector3(-25, 0.08, -30),                    // 2: Turn onto Yard Road
        new THREE.Vector3(bx, 0.08, -30),                     // 3: Yard Warehouse Bay
        new THREE.Vector3(bx, 0.08, -12),                     // 4: Down Berth Cross Lane
        new THREE.Vector3(bx, 0.08, 6),                       // 5: Quay Crane Transfer Stop!
        new THREE.Vector3(bx + 18, 0.08, 6),                  // 6: Quay Departure Lane
        new THREE.Vector3(totalQuayLength + 25, 0.08, 6),     // 7: East Perimeter Turn
        new THREE.Vector3(totalQuayLength + 25, 0.08, -65),   // 8: Turn onto Rail Road
        new THREE.Vector3(bx, 0.08, -65),                     // 9: Rail Siding Stop
        new THREE.Vector3(-25, 0.08, -65),                    // 10: West Connector Rail Junction
        new THREE.Vector3(-25, 0.08, -45)                     // 11: Return Loop Junction
      ];

      const curve = new THREE.CatmullRomCurve3(waypoints, true, 'centripetal', 0.2);
      const curveLength = curve.getLength();

      // Find exact curve parameter t closest to quay crane stop (bx, 0.08, 6)
      let exportCraneStopT = 0.44;
      let bestDistSq = Infinity;
      for (let s = 0.0; s < 1.0; s += 0.002) {
        const p = curve.getPointAt(s);
        const dSq = (p.x - bx) * (p.x - bx) + (p.z - 6) * (p.z - 6);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          exportCraneStopT = s;
        }
      }

      this.roadCurves.push({
        dockIndex: d,
        curve,
        curveLength,
        craneStopT: 0.44, // Under crane at Z = 6
        exportCraneStopT,
        yardStopT: 0.26   // At warehouse bay at Z = -30
      });
    }
  }

  /**
   * Create 1:1 real truck mesh using uniform-scaled GLB model or procedural tractor.
   */
  async createTruckMesh(vehicleData) {
    const THREE = this.THREE;
    const truckGroup = new THREE.Group();
    truckGroup.name = `real_truck_${vehicleData.id}`;

    // 1. Load standalone terminal tractor from modelLibrary (uniform scale: length = 9.2m)
    const glbTruck = await modelLibrary.getTruck();
    if (glbTruck) {
      truckGroup.add(glbTruck);
    } else {
      // Procedural Terminal Tractor Fallback (uniformly proportioned)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 2.4), this.cabMat);
      cab.position.set(0, 1.8, 2.8);
      cab.castShadow = true;
      truckGroup.add(cab);

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.6, 9.2), this.chassisMat);
      chassis.position.set(0, 0.8, -0.6);
      chassis.castShadow = true;
      truckGroup.add(chassis);

      const wheelGeom = new THREE.CylinderGeometry(0.5, 0.5, 0.4, 8);
      wheelGeom.rotateZ(Math.PI / 2);
      const wheelPositions = [
        [1.3, 0.5, 2.8], [-1.3, 0.5, 2.8],
        [1.3, 0.5, -3.2], [-1.3, 0.5, -3.2],
        [1.3, 0.5, -4.4], [-1.3, 0.5, -4.4]
      ];
      wheelPositions.forEach(wp => {
        const w = new THREE.Mesh(wheelGeom, this.wheelMat);
        w.position.set(...wp);
        truckGroup.add(w);
      });
    }

    // 2. Amber / Red Flashing Hazard Beacon
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), this.beaconActiveMat);
    beacon.position.set(0, 3.4, 2.8);
    truckGroup.add(beacon);

    // 3. Bed-Mounted 3D Container (Visible only during loaded / delivering stages)
    const bedContainerGroup = new THREE.Group();
    bedContainerGroup.name = `truck_bed_container_${vehicleData.id}`;
    const contGeom = new THREE.BoxGeometry(2.5, 2.6, 6.2);
    const contMesh = new THREE.Mesh(contGeom, this.cargoMaterials.General);
    contMesh.position.set(0, 1.3, 0);
    contMesh.castShadow = true;
    bedContainerGroup.add(contMesh);

    bedContainerGroup.position.set(0, 0.8, -1.2);
    bedContainerGroup.rotation.set(0, 0, 0);
    bedContainerGroup.visible = false;
    truckGroup.add(bedContainerGroup);

    // Initial parking spot position (elevation strictly 0.08m, yaw 0, zero pitch/roll)
    const truckIdNum = parseInt(vehicleData.id.replace(/\D/g, '') || '101', 10);
    const parkIdx = truckIdNum % 8;
    const parkX = -32 + (parkIdx % 4) * 8;
    const parkZ = -52 - Math.floor(parkIdx / 4) * 8;
    truckGroup.position.set(parkX, 0.08, parkZ);
    truckGroup.rotation.set(0, 0, 0);

    return {
      id: vehicleData.id,
      group: truckGroup,
      beacon,
      bedContainer: bedContainerGroup,
      bedMesh: contMesh,
      data: vehicleData,
      state: 'idle', // 'idle' | 'allocated' | 'loaded' | 'delivering' | 'done' | 'maintenance'
      currentSpeed: 0, // m/s
      targetSpeed: 0,
      progress: (parkIdx * 0.12) % 1.0,
      curveIdx: parkIdx % Math.max(1, this.roadCurves.length),
      parkPos: new THREE.Vector3(parkX, 0.08, parkZ),
      isParked: true,
      stopTimer: 0,
      active: true
    };
  }

  /**
   * Update fleet 1:1 with database vehicle records.
   * Matches live fields: status, fuel, health, driver, assigned container, destination.
   */
  async updateVehicles(vehiclesData, dispatchesData, allocationsData) {
    const list = Array.isArray(vehiclesData) ? vehiclesData : [];

    // Toggle "No trucks allocated" label if database has no trucks
    if (this.noTrucksBadge) {
      this.noTrucksBadge.style.display = list.length === 0 ? 'block' : 'none';
    }

    if (list.length === 0) {
      // Remove all trucks if 0 in data
      for (const [id, tObj] of this.trucks.entries()) {
        this.group.remove(tObj.group);
      }
      this.trucks.clear();
      return;
    }

    const activeIds = new Set();

    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      activeIds.add(v.id);

      let tObj = this.trucks.get(v.id);
      if (!tObj) {
        tObj = await this.createTruckMesh(v);
        this.group.add(tObj.group);
        this.trucks.set(v.id, tObj);
      }

      tObj.data = v;
      this.syncTruckStateMachine(tObj, v);
    }

    // Remove any trucks not present in the live data
    for (const [id, tObj] of this.trucks.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(tObj.group);
        this.trucks.delete(id);
      }
    }

    // Initialize or sync reach stackers matching active dock count
    if (this.reachStackers.length === 0) {
      this.initReachStackers(Math.max(1, this.roadCurves.length));
    }
  }

  /**
   * Sync truck 5-stage state machine from live database telemetry.
   */
  syncTruckStateMachine(tObj, v) {
    if (tObj.exportTask) {
      return;
    }

    const status = v.status;
    const hasCargo = !!v.assigned_container;

    if (status === 'Maintenance') {
      tObj.state = 'maintenance';
      tObj.isParked = true;
      tObj.group.position.set(-38, 0.08, -35); // Workshop service bay
      tObj.group.rotation.set(0, Math.PI / 2, 0);
      tObj.beacon.material = this.beaconMaintMat;
      tObj.beacon.visible = true;
      tObj.bedContainer.visible = false;
      return;
    }

    tObj.beacon.material = this.beaconActiveMat;

    if (status === 'Idle' || status === 'Available') {
      tObj.state = 'idle';
      tObj.isParked = true;
      tObj.group.position.copy(tObj.parkPos);
      tObj.group.rotation.set(0, 0, 0);
      tObj.bedContainer.visible = false;
      tObj.beacon.visible = false;
    } else if (status === 'Loading') {
      tObj.state = hasCargo ? 'loaded' : 'allocated';
      tObj.isParked = false;
      tObj.beacon.visible = true;
      tObj.bedContainer.visible = hasCargo;

      // Route to assigned berth or crane
      if (v.assigned_berth) {
        const bIdx = Math.max(0, parseInt(String(v.assigned_berth).replace(/\D/g, '') || '1', 10) - 1);
        tObj.curveIdx = bIdx % Math.max(1, this.roadCurves.length);
      }
    } else if (status === 'Moving') {
      tObj.state = 'delivering';
      tObj.isParked = false;
      tObj.beacon.visible = true;
      tObj.bedContainer.visible = true; // Container shown mounted on chassis bed

      // Update container color from cargo type
      const cargo = v.assigned_cargo || 'General';
      if (this.cargoMaterials[cargo]) {
        tObj.bedMesh.material = this.cargoMaterials[cargo];
      }
    }
  }

  initReachStackers(dockCount = layout.getBerthCount()) {
    const THREE = this.THREE;
    for (let d = 0; d < dockCount; d++) {
      const bx = layout.berthCenterX(d);
      const stackerGroup = new THREE.Group();
      stackerGroup.name = `reach_stacker_${d}`;

      const body = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.5, 3.2), this.stackerMat);
      body.position.set(0, 2.2, 0);
      body.castShadow = true;
      stackerGroup.add(body);

      const boom = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 1.2), this.stackerMat);
      boom.position.set(2, 5.5, 0);
      boom.rotation.z = Math.PI / 6;
      stackerGroup.add(boom);

      const spreader = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.8, 2.6), this.chassisMat);
      spreader.position.set(6.5, 6.5, 0);
      stackerGroup.add(spreader);

      stackerGroup.position.set(bx + 14, 0, -20);
      this.group.add(stackerGroup);
      this.reachStackers.push(stackerGroup);
    }
  }

  setSpeed(multiplier) {
    this.speedMultiplier = Math.max(0.25, Math.min(4.0, multiplier));
  }

  update(dt, timeSec) {
    const THREE = this.THREE;

    // Environmental speed penalty from presets
    let weatherPenalty = 1.0;
    if (this.isMonsoon) weatherPenalty *= 0.55; // Monsoon rain slows trucks
    if (this.isFuelShortage) weatherPenalty *= 0.65; // Fuel conservation crawl

    const effectiveDt = dt * this.speedMultiplier * weatherPenalty;

    // List active moving trucks for anti-collision queueing
    const activeMovingTrucks = [];
    for (const tObj of this.trucks.values()) {
      if (!tObj.isParked && (tObj.exportTask || tObj.state === 'allocated' || tObj.state === 'delivering' || tObj.state === 'loaded')) {
        activeMovingTrucks.push(tObj);
      }
    }

    for (const tObj of activeMovingTrucks) {
      const pathInfo = this.roadCurves[tObj.curveIdx];
      if (!pathInfo) continue;

      // Realistic speed selection based on current road zone:
      // - Quay apron (Z > 0): 8 km/h = 2.22 m/s
      // - Yard / distribution road (Z <= 0): 25 km/h = 6.94 m/s
      const currentPos = tObj.group.position;
      let desiredSpeed = currentPos.z > 0 ? 2.3 : 7.0;

      // Cornering deceleration: slow down near sharp turns
      const t = tObj.progress;
      const isNearCorner = (t > 0.05 && t < 0.12) || (t > 0.48 && t < 0.55) || (t > 0.70 && t < 0.77);
      if (isNearCorner) {
        desiredSpeed = Math.min(desiredSpeed, 2.0); // 7 km/h cornering
      }

      // Quay transfer run (export pickup or import drop-off): drive to crane stop and wait
      if (tObj.exportTask) {
        const stopT = pathInfo.exportCraneStopT !== undefined ? pathInfo.exportCraneStopT : pathInfo.craneStopT;
        if (!tObj.exportTask.pickedUp) {
          const distToCrane = Math.abs(tObj.progress - stopT);
          if (tObj.exportTask.waitingAtQuay || distToCrane < 0.015) {
            tObj.exportTask.waitingAtQuay = true;
            tObj.progress = stopT;
            const stopPt = pathInfo.curve.getPointAt(stopT);
            tObj.group.position.set(stopPt.x, 0.08 + Math.sin(timeSec * 25) * 0.004, stopPt.z);
            tObj.group.rotation.x = 0;
            tObj.group.rotation.z = 0;
            tObj.currentSpeed = 0;
            tObj.beacon.visible = (Math.sin(timeSec * 6) > 0);
            continue;
          }
        } else if (tObj.progress >= 0.72) {
          tObj.exportTask = null;
          tObj.bedContainer.visible = false;
          this.syncTruckStateMachine(tObj, tObj.data || { status: 'Available' });
          continue;
        }
      }

      // Crane stop pause logic (at quay transfer stop)
      const distToCrane = Math.abs(tObj.progress - pathInfo.craneStopT);
      if (distToCrane < 0.015 && tObj.stopTimer <= 0 && tObj.state === 'allocated') {
        tObj.stopTimer = 3.0; // 3-second container pickup pause
        tObj.state = 'loaded';
        tObj.bedContainer.visible = true;
      }

      if (tObj.stopTimer > 0) {
        tObj.stopTimer -= effectiveDt;
        tObj.currentSpeed = 0;
        // Engine idle on road surface (elevation 0.08m +/- 0.005m, zero pitch/roll)
        tObj.group.position.y = 0.08 + Math.sin(timeSec * 25) * 0.004;
        tObj.group.rotation.x = 0;
        tObj.group.rotation.z = 0;
        continue;
      }

      // --- Anti-Collision & Queueing Logic ---
      // Check distance to any truck ahead on the road network
      let queueStop = false;
      for (const other of activeMovingTrucks) {
        if (other === tObj) continue;
        const dX = other.group.position.x - tObj.group.position.x;
        const dZ = other.group.position.z - tObj.group.position.z;
        const dist = Math.sqrt(dX * dX + dZ * dZ);

        if (dist < 14.0) {
          // Check if other truck is ahead in our travel direction
          const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), tObj.group.rotation.y);
          const toOther = new THREE.Vector3(dX, 0, dZ).normalize();
          const dot = forward.dot(toOther);

          if (dot > 0.6) {
            // Other truck is in front of us in the same lane!
            if (dist < 8.5) {
              queueStop = true;
              desiredSpeed = 0; // Queue and stop!
              break;
            } else {
              desiredSpeed = Math.min(desiredSpeed, other.currentSpeed * 0.8);
            }
          }
        }
      }

      // Smooth acceleration & deceleration (kinematic inertia)
      tObj.targetSpeed = desiredSpeed;
      tObj.currentSpeed = THREE.MathUtils.lerp(tObj.currentSpeed, tObj.targetSpeed, Math.min(1, effectiveDt * 2.5));

      if (tObj.currentSpeed > 0.05) {
        // Advance along CatmullRomCurve3: progress delta = (speed * dt) / curveLength
        const deltaProgress = (tObj.currentSpeed * effectiveDt) / pathInfo.curveLength;
        tObj.progress = (tObj.progress + deltaProgress) % 1.0;

        const pos = pathInfo.curve.getPointAt(tObj.progress);
        const tangent = pathInfo.curve.getTangentAt(tObj.progress);

        tObj.group.position.set(pos.x, 0.08, pos.z);

        // Yaw-only orientation on horizontal XZ plane with shortest-path angular smoothing
        if (tangent) {
          const targetYaw = Math.atan2(tangent.x, tangent.z);
          let diff = targetYaw - tObj.group.rotation.y;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // Shortest angular distance [-PI, PI]
          tObj.group.rotation.y += diff * Math.min(1, effectiveDt * 6.0);
        }

        // Strict enforcement: ZERO pitch, ZERO roll
        tObj.group.rotation.x = 0;
        tObj.group.rotation.z = 0;

        // Pulse beacon while on active run
        tObj.beacon.visible = (Math.sin(timeSec * 6) > 0);
      } else {
        // Enforce level orientation when stopped
        tObj.group.position.y = 0.08;
        tObj.group.rotation.x = 0;
        tObj.group.rotation.z = 0;
      }
    }
  }

  /**
   * Dispatch a truck for a quay transfer run (mode: 'export' | 'import') to a berth's quay crane stop.
   */
  dispatchQuayTruck(truckId, berthId, containerId, containerData, mode = 'export') {
    if (!this.roadCurves || this.roadCurves.length === 0) return null;
    const berthIdx = layout.berthIndexById(berthId || 'B1') % this.roadCurves.length;
    const bx = layout.berthCenterX(berthIdx);

    let tObj = truckId ? this.trucks.get(truckId) : null;
    if (!tObj || tObj.state === 'maintenance' || (tObj.exportTask && !tObj.exportTask.pickedUp)) {
      tObj = null;
      let bestDist = Infinity;
      // Prefer nearest idle/available truck, otherwise any non-maintenance truck not waiting at quay
      for (const candidate of this.trucks.values()) {
        if (candidate.state === 'maintenance') continue;
        if (candidate.exportTask && !candidate.exportTask.pickedUp) continue;
        const isIdle = candidate.state === 'idle' || candidate.data.status === 'Idle' || candidate.data.status === 'Available';
        const d = Math.hypot(candidate.group.position.x - bx, candidate.group.position.z - 6) + (isIdle ? 0 : 1000);
        if (d < bestDist) {
          bestDist = d;
          tObj = candidate;
        }
      }
    }
    if (!tObj) return null;

    const pathInfo = this.roadCurves[berthIdx];
    const stopT = pathInfo.exportCraneStopT !== undefined ? pathInfo.exportCraneStopT : pathInfo.craneStopT;
    const startT = (stopT - 0.005 + 1.0) % 1.0; // Pull into quay crane stop cleanly (~5m approach)
    const startPt = pathInfo.curve.getPointAt(startT);
    const startTan = pathInfo.curve.getTangentAt(startT);

    tObj.exportTask = {
      mode,
      berthId: berthId || layout.berthIdByIndex(berthIdx),
      berthIdx,
      containerId,
      waitingAtQuay: false,
      pickedUp: false
    };
    tObj.isParked = false;
    tObj.state = mode === 'export' ? 'loaded' : 'allocated';
    tObj.curveIdx = berthIdx;
    tObj.progress = startT;
    tObj.stopTimer = 0;
    tObj.currentSpeed = 2.0;
    tObj.group.position.set(startPt.x, 0.08, startPt.z);
    if (startTan) {
      tObj.group.rotation.y = Math.atan2(startTan.x, startTan.z);
    }
    tObj.group.rotation.x = 0;
    tObj.group.rotation.z = 0;
    tObj.beacon.material = this.beaconActiveMat;
    tObj.beacon.visible = true;

    const cargo = (containerData && containerData.cargo_type) || 'General';
    if (this.cargoMaterials[cargo]) {
      tObj.bedMesh.material = this.cargoMaterials[cargo];
    } else {
      tObj.bedMesh.material = this.cargoMaterials.General;
    }
    tObj.bedContainer.visible = (mode === 'export');
    return tObj;
  }

  dispatchExportTruck(truckId, berthId, containerId, containerData) {
    return this.dispatchQuayTruck(truckId, berthId, containerId, containerData, 'export');
  }

  getAssignedQuayTruckId(berthId, containerId) {
    const berthIdx = layout.berthIndexById(berthId || 'B1');
    for (const tObj of this.trucks.values()) {
      if (tObj.exportTask && !tObj.exportTask.pickedUp) {
        if (containerId && tObj.exportTask.containerId === containerId) return tObj.id;
        if (tObj.exportTask.berthIdx === berthIdx || tObj.exportTask.berthId === berthId) return tObj.id;
      }
    }
    return null;
  }

  onQuayTruckDropped(tObj, containerData) {
    if (!tObj) return;
    const cargo = (containerData && containerData.cargo_type) || 'General';
    if (this.cargoMaterials[cargo]) {
      tObj.bedMesh.material = this.cargoMaterials[cargo];
    }
    tObj.bedContainer.visible = true;
    if (tObj.exportTask) {
      tObj.exportTask.waitingAtQuay = false;
      tObj.exportTask.pickedUp = true;
    }
  }

  getExportTruckAtQuayStop(berthId, containerId) {
    const berthIdx = layout.berthIndexById(berthId || 'B1');
    for (const tObj of this.trucks.values()) {
      if (tObj.exportTask && tObj.exportTask.waitingAtQuay && !tObj.exportTask.pickedUp) {
        if (containerId && tObj.exportTask.containerId === containerId) return tObj;
        if (tObj.exportTask.berthIdx === berthIdx || tObj.exportTask.berthId === berthId) return tObj;
      }
    }
    return null;
  }

  onExportTruckGrabbed(tObj) {
    if (!tObj) return;
    tObj.bedContainer.visible = false;
    if (tObj.exportTask) {
      tObj.exportTask.waitingAtQuay = false;
      tObj.exportTask.pickedUp = true;
    }
  }

  releaseBerthExportTrucks(berthId) {
    const berthIdx = layout.berthIndexById(berthId || 'B1');
    for (const tObj of this.trucks.values()) {
      if (tObj.exportTask && (tObj.exportTask.berthId === berthId || tObj.exportTask.berthIdx === berthIdx)) {
        tObj.bedContainer.visible = false;
        tObj.exportTask = null;
        this.syncTruckStateMachine(tObj, tObj.data || { status: 'Available' });
      }
    }
  }

  getVehicleByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('real_truck_')) {
        const id = curr.name.replace('real_truck_', '');
        const obj = this.trucks.get(id);
        if (obj) {
          return {
            id: obj.id,
            status: obj.data.status || (obj.isParked ? 'Idle' : 'Moving'),
            fuel: obj.data.fuel_pct !== undefined ? obj.data.fuel_pct : obj.data.fuel,
            fuel_pct: obj.data.fuel_pct !== undefined ? obj.data.fuel_pct : obj.data.fuel,
            health: obj.data.health_pct !== undefined ? obj.data.health_pct : obj.data.health,
            health_pct: obj.data.health_pct !== undefined ? obj.data.health_pct : obj.data.health,
            distance: obj.data.distance_km !== undefined ? obj.data.distance_km : obj.data.distance,
            driver: obj.data.driver || 'Driver On Duty',
            assigned_container: obj.data.assigned_container || 'None',
            destination: obj.data.destination || (obj.isParked ? 'Depot Bay' : 'Yard Transit')
          };
        }
      }
      curr = curr.parent;
    }
    return null;
  }

  dispose() {
    this.scene.remove(this.group);
    this.trucks.forEach(t => {
      t.group.traverse(c => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          if (Array.isArray(c.material)) c.material.forEach(m => m.dispose());
          else c.material.dispose();
        }
      });
    });
    this.trucks.clear();
    this.reachStackers = [];
    if (this.noTrucksBadge && this.noTrucksBadge.parentNode) {
      this.noTrucksBadge.parentNode.removeChild(this.noTrucksBadge);
    }
  }
}
