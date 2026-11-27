/**
 * vehicles.js - Pooled Terminal Trucks with CatmullRomCurve3 Spline Road Paths
 * 6-10 trucks per dock navigating between Gate, Yard, and Berths.
 * Trucks stop at cranes to load/unload. Speed/count respond to Dispatches, 1x/2x/4x,
 * and visibly throttle under Fuel Shortage and Monsoon Delay presets.
 */

import { modelLibrary } from './modelLibrary.js';

export class VehicleFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);
    this.berthSpacing = 85;

    this.group = new this.THREE.Group();
    this.group.name = 'vehicle_fleet';
    this.scene.add(this.group);

    this.trucks = []; // Pooled truck objects
    this.reachStackers = [];
    this.speedMultiplier = 1.0;
    this.isFuelShortage = false;
    this.isMonsoon = false;

    this.initSplinePaths();
    this.initMaterials();
  }

  initMaterials() {
    const THREE = this.THREE;
    this.cabMat = new THREE.MeshLambertMaterial({ color: 0xff6a1f });
    this.chassisMat = new THREE.MeshLambertMaterial({ color: 0x1f2933 });
    this.wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    this.stackerMat = new THREE.MeshLambertMaterial({ color: 0xf1c40f }); // High-vis yellow
  }

  /**
   * Build smooth CatmullRomCurve3 spline road network across the terminal.
   * Tracks follow connected road ribbons at uniform y = 0.08.
   */
  initSplinePaths(dockCount = 4, berthSpacing = 80) {
    const THREE = this.THREE;
    this.berthSpacing = berthSpacing || this.berthSpacing;
    this.roadCurves = [];
    const totalQuayLength = dockCount * this.berthSpacing;

    for (let d = 0; d < dockCount; d++) {
      const bx = (d + 0.5) * this.berthSpacing;

      // Closed loop for this dock zone on the continuous connected road network
      const waypoints = [
        new THREE.Vector3(-35, 0.08, -45),                    // 1. Gate approach
        new THREE.Vector3(-25, 0.08, -45),                    // 2. West perimeter connector
        new THREE.Vector3(-25, 0.08, -30),                    // 3. Turn onto Yard distribution road
        new THREE.Vector3(bx, 0.08, -30),                     // 4. Warehouse loading bay
        new THREE.Vector3(bx, 0.08, -12),                     // 5. Down Berth cross lane
        new THREE.Vector3(bx, 0.08, 6),                       // 6. Quay crane loading stop!
        new THREE.Vector3(bx + 18, 0.08, 6),                  // 7. Post-crane outbound on Quay road
        new THREE.Vector3(totalQuayLength + 25, 0.08, 6),     // 8. East perimeter turn
        new THREE.Vector3(totalQuayLength + 25, 0.08, -65),   // 9. East connector to Rail road
        new THREE.Vector3(bx, 0.08, -65),                     // 10. Rail terminal transfer stop
        new THREE.Vector3(-25, 0.08, -65),                    // 11. West connector rail junction
        new THREE.Vector3(-25, 0.08, -45)                     // 12. Approach gate exit
      ];

      const curve = new THREE.CatmullRomCurve3(waypoints, true, 'centripetal', 0.2);
      this.roadCurves.push({
        dockIndex: d,
        curve,
        craneStopT: 0.45 // Parameter t where truck stops under the crane at Z = 6
      });
    }
  }

  async createTruckMesh(id, index) {
    const THREE = this.THREE;
    const truckGroup = new THREE.Group();
    truckGroup.name = `pooled_truck_${id}`;

    // Try separated Truck GLB from modelLibrary
    const glbTruck = await modelLibrary.getTruck();
    if (glbTruck) {
      truckGroup.add(glbTruck);
    } else {
      // Procedural Terminal Tractor Fallback
      const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 2.4), this.cabMat);
      cab.position.set(3.2, 1.8, 0);
      cab.castShadow = true;
      truckGroup.add(cab);

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.6, 2.4), this.chassisMat);
      chassis.position.set(-2.5, 1.0, 0);
      chassis.castShadow = true;
      truckGroup.add(chassis);

      const wheelGeom = new THREE.CylinderGeometry(0.5, 0.5, 0.4, 8);
      wheelGeom.rotateX(Math.PI / 2);
      const wheelPositions = [
        [3.2, 0.5, 1.3], [3.2, 0.5, -1.3],
        [1.0, 0.5, 1.3], [1.0, 0.5, -1.3],
        [-6.5, 0.5, 1.3], [-6.5, 0.5, -1.3],
        [-7.8, 0.5, 1.3], [-7.8, 0.5, -1.3]
      ];
      wheelPositions.forEach(wp => {
        const w = new THREE.Mesh(wheelGeom, this.wheelMat);
        w.position.set(...wp);
        truckGroup.add(w);
      });
    }

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 6), this.beaconMat);
    beacon.position.set(3.2, 3.4, 0);
    beacon.visible = false;
    truckGroup.add(beacon);

    return {
      id,
      index,
      group: truckGroup,
      beacon,
      curveIdx: index % this.roadCurves.length,
      progress: (index * 0.12) % 1.0,
      baseSpeed: 0.045, // fraction of spline per second
      isStoppedAtCrane: false,
      craneStopTimer: 0,
      active: true
    };
  }

  /**
   * Initialize truck pool (6-10 trucks per dock) and Reach Stackers
   */
  async initTruckPool(dockCount = 4, trucksPerDock = 7, berthSpacing = 80) {
    if (this.trucks.length > 0) return;

    this.berthSpacing = berthSpacing || this.berthSpacing;
    this.initSplinePaths(dockCount, this.berthSpacing);
    const totalTrucks = dockCount * trucksPerDock;

    for (let i = 0; i < totalTrucks; i++) {
      const truckObj = await this.createTruckMesh(`TRK-${101 + i}`, i);
      this.group.add(truckObj.group);
      this.trucks.push(truckObj);
    }

    // Build Reach Stackers matching equipment in Yard
    this.initReachStackers(dockCount);
  }

  initReachStackers(dockCount) {
    const THREE = this.THREE;
    for (let d = 0; d < dockCount; d++) {
      const bx = (d + 0.5) * this.berthSpacing;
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

  /**
   * Update active fleet state based on database dispatches, preset modes, and live data.
   */
  updateVehicles(vehiclesData, dispatchesData) {
    const dispatchCount = (dispatchesData || []).filter(d => d.status !== 'Departed').length;

    // Check presets: Fuel Shortage and Monsoon Delay
    this.isFuelShortage = (window.SC && window.SC.cd >= 2 && window.SC.xs >= 2) || false;
    this.isMonsoon = (window.SC && window.SC.cd === 1 && window.SC.xs === 2) || false;

    // Throttle active trucks if Fuel Shortage is active
    const maxActive = this.isFuelShortage ? Math.floor(this.trucks.length * 0.45) : this.trucks.length;

    this.trucks.forEach((t, i) => {
      t.active = i < maxActive;
      t.group.visible = t.active;
    });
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

    for (const tObj of this.trucks) {
      if (!tObj.active) continue;

      const pathInfo = this.roadCurves[tObj.curveIdx];
      if (!pathInfo) continue;

      // Crane stop logic: pause for 2.5s when arriving under the quay crane
      const distToStop = Math.abs(tObj.progress - pathInfo.craneStopT);
      if (distToStop < 0.015 && !tObj.isStoppedAtCrane) {
        tObj.isStoppedAtCrane = true;
        tObj.craneStopTimer = 2.5; // 2.5-second container transfer pause
      }

      if (tObj.isStoppedAtCrane) {
        tObj.craneStopTimer -= effectiveDt;
        // Engine vibration while loading under crane
        tObj.group.position.y = Math.sin(timeSec * 30) * 0.02;

        if (tObj.craneStopTimer <= 0) {
          tObj.isStoppedAtCrane = false;
          tObj.progress = pathInfo.craneStopT + 0.02; // Resume past stop point
        }
        continue;
      }

      // Advance along CatmullRomCurve3
      tObj.progress = (tObj.progress + tObj.baseSpeed * effectiveDt) % 1.0;

      // Sample curve position and tangent
      const pos = pathInfo.curve.getPointAt(tObj.progress);
      const tangent = pathInfo.curve.getTangentAt(tObj.progress);

      tObj.group.position.copy(pos);

      // Smooth heading orientation along road tangent
      if (tangent) {
        const heading = Math.atan2(tangent.x, tangent.z);
        tObj.group.rotation.y = heading - Math.PI / 2;
      }
    }
  }

  getVehicleByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('pooled_truck_')) {
        const id = curr.name.replace('pooled_truck_', '');
        const obj = this.trucks.find(t => t.id === id);
        return obj ? { id: obj.id, status: obj.isStoppedAtCrane ? 'Loading' : 'Moving', fuel: 85, health: 92 } : null;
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
    this.trucks = [];
    this.reachStackers = [];
  }
}
