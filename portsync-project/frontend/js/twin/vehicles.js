/**
 * vehicles.js - Terminal Tractors (TRK-101 to TRK-108) with Lane Pathfinding
 * Defined circulation lanes between Quay, Yard stacks, Depot and Rail/Gate heads.
 */

export class VehicleFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'vehicle_fleet';
    this.scene.add(this.group);

    this.trucks = new Map(); // id -> truckObject
    this.initMaterials();
    this.initWaypoints();
  }

  initMaterials() {
    const THREE = this.THREE;
    this.cabMat = new THREE.MeshLambertMaterial({ color: 0xff6a1f }); // Harbour signal orange cab
    this.chassisMat = new THREE.MeshLambertMaterial({ color: 0x1f2933 }); // Dark steel chassis
    this.glassMat = new THREE.MeshBasicMaterial({ color: 0xcfe2f3 });
    this.wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  }

  // Predefined terminal traffic lane waypoints (closed circulation loop)
  initWaypoints() {
    const THREE = this.THREE;
    this.laneLoop = [
      new THREE.Vector3(15, 0, 6),    // Quay crane lane (west)
      new THREE.Vector3(120, 0, 6),   // Quay crane lane (mid)
      new THREE.Vector3(260, 0, 6),   // Quay crane lane (east)
      new THREE.Vector3(275, 0, -20), // East transfer curve
      new THREE.Vector3(240, 0, -50), // Yard transfer lane (east)
      new THREE.Vector3(140, 0, -50), // Yard transfer lane (mid)
      new THREE.Vector3(30, 0, -50),  // Yard transfer lane (west)
      new THREE.Vector3(10, 0, -25)   // West transfer curve
    ];

    // Depot parking bays for Idle trucks (Z = -60)
    this.depotSlots = [];
    for (let i = 0; i < 12; i++) {
      this.depotSlots.push(new THREE.Vector3(35 + i * 8, 0, -62));
    }
  }

  createTruckMesh(truckData, index) {
    const THREE = this.THREE;
    const truckGroup = new THREE.Group();
    truckGroup.name = `truck_${truckData.id}`;

    // 1. Terminal Tractor Driver Cab
    const cabGeom = new THREE.BoxGeometry(3.2, 2.8, 2.4);
    const cab = new THREE.Mesh(cabGeom, this.cabMat);
    cab.position.set(3.2, 1.8, 0);
    cab.castShadow = true;
    truckGroup.add(cab);

    // Windshield
    const wsGeom = new THREE.BoxGeometry(0.2, 1.4, 2.1);
    const ws = new THREE.Mesh(wsGeom, this.glassMat);
    ws.position.set(4.8, 2.1, 0);
    truckGroup.add(ws);

    // 2. Skeletal 40ft Container Chassis Trailer
    const chassisGeom = new THREE.BoxGeometry(11.5, 0.6, 2.4);
    const chassis = new THREE.Mesh(chassisGeom, this.chassisMat);
    chassis.position.set(-2.5, 1.0, 0);
    chassis.castShadow = true;
    truckGroup.add(chassis);

    // 3. Rubber Wheels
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

    // 4. Maintenance / Warning Beacon
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 6), this.beaconMat);
    beacon.position.set(3.2, 3.4, 0);
    beacon.visible = false;
    truckGroup.add(beacon);

    const initialPos = this.depotSlots[index % this.depotSlots.length];
    truckGroup.position.copy(initialPos);

    return {
      id: truckData.id,
      group: truckGroup,
      beacon,
      data: truckData,
      waypointIdx: index % this.laneLoop.length,
      currentPos: initialPos.clone(),
      targetPos: initialPos.clone(),
      speed: 12.0 // meters per sec
    };
  }

  updateVehicles(vehiclesData) {
    (vehiclesData || []).forEach((v, i) => {
      let tObj = this.trucks.get(v.id);
      if (!tObj) {
        tObj = this.createTruckMesh(v, i);
        this.group.add(tObj.group);
        this.trucks.set(v.id, tObj);
      }
      tObj.data = v;

      // Status visual mapping
      if (v.status === 'Maintenance') {
        tObj.beacon.visible = true;
      } else {
        tObj.beacon.visible = false;
      }
    });
  }

  update(dt, timeSec) {
    const THREE = this.THREE;

    for (const tObj of this.trucks.values()) {
      const status = tObj.data.status;

      if (status === 'Moving' || status === 'Active' || status === 'On trip') {
        // Patrol along defined terminal traffic loop
        const targetWp = this.laneLoop[tObj.waypointIdx];
        const pos = tObj.group.position;

        const dist = pos.distanceTo(targetWp);
        if (dist < 4.0) {
          tObj.waypointIdx = (tObj.waypointIdx + 1) % this.laneLoop.length;
        } else {
          // Drive smoothly towards waypoint
          const dir = new THREE.Vector3().subVectors(targetWp, pos).normalize();
          pos.addScaledVector(dir, Math.min(dist, tObj.speed * dt));

          // Rotate truck smoothly in heading direction
          const targetAngle = Math.atan2(dir.x, dir.z);
          tObj.group.rotation.y = targetAngle - Math.PI / 2;
        }
      } else if (status === 'Loading') {
        // Paused under quay crane or yard block
        // Subtle engine vibration
        tObj.group.position.y = Math.sin(timeSec * 25) * 0.02;
      } else if (status === 'Maintenance') {
        // Parked with beacon flashing
        tObj.beacon.visible = (Math.sin(timeSec * 8) > 0);
      } else {
        // Idle at depot slot
        tObj.group.position.y = 0;
      }
    }
  }

  getVehicleByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('truck_')) {
        const id = curr.name.replace('truck_', '');
        const obj = this.trucks.get(id);
        return obj ? obj.data : null;
      }
      curr = curr.parent;
    }
    return null;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
