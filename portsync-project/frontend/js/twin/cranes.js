/**
 * cranes.js - Ship-to-Shore (STS) Quay Cranes with Kinematic Discharge Cycle
 * A-frame legs, portal beam, hinged boom, rolling trolley, spreader on cables.
 */

export class CraneFleet {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.THREE = window.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'quay_cranes';
    this.scene.add(this.group);

    this.cranes = new Map(); // id -> craneObject
    this.initCraneMaterials();
  }

  initCraneMaterials() {
    const THREE = this.THREE;

    this.craneSteelMat = new THREE.MeshLambertMaterial({ color: 0x1f7a8c }); // Deep industrial teal
    this.craneLegMat = new THREE.MeshLambertMaterial({ color: 0x274c5e }); // Structural grey-blue
    this.craneCabMat = new THREE.MeshBasicMaterial({ color: 0xdff9fb }); // Glass cab
    this.spreaderMat = new THREE.MeshLambertMaterial({ color: 0xf39c12 }); // High-vis yellow spreader
    this.cableMat = new THREE.MeshBasicMaterial({ color: 0x111111 }); // Steel wire rope
    this.activeBeaconMat = new THREE.MeshBasicMaterial({ color: 0x00e5a3 }); // Green active
    this.maintBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 }); // Red maintenance
  }

  createCraneMesh(craneData, index) {
    const THREE = this.THREE;
    const craneGroup = new THREE.Group();
    craneGroup.name = `crane_${craneData.id}`;

    // 1. A-Frame Gantry Portal Legs (spanning quay lane from Z=0 to Z=16)
    const legGeom = new THREE.BoxGeometry(1.6, 26, 1.6);
    // 4 Portal Legs
    const legPositions = [
      [-6, 13, 0], [6, 13, 0],
      [-6, 13, 16], [6, 13, 16]
    ];
    legPositions.forEach(lp => {
      const leg = new THREE.Mesh(legGeom, this.craneLegMat);
      leg.position.set(...lp);
      leg.castShadow = true;
      craneGroup.add(leg);
    });

    // Cross-portal beams
    const beamGeom = new THREE.BoxGeometry(14, 2.5, 2.5);
    const beam1 = new THREE.Mesh(beamGeom, this.craneSteelMat);
    beam1.position.set(0, 24, 0);
    const beam2 = new THREE.Mesh(beamGeom, this.craneSteelMat);
    beam2.position.set(0, 24, 16);
    craneGroup.add(beam1);
    craneGroup.add(beam2);

    // 2. Machine House & Upper Structure
    const houseGeom = new THREE.BoxGeometry(16, 8, 12);
    const house = new THREE.Mesh(houseGeom, this.craneSteelMat);
    house.position.set(0, 28, 4);
    house.castShadow = true;
    craneGroup.add(house);

    // Status Indicator Beacon on top of machinery house
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), this.activeBeaconMat);
    beacon.position.set(0, 32.5, 4);
    craneGroup.add(beacon);

    // 3. Hinged Boom Structure
    const boomPivot = new THREE.Group();
    boomPivot.position.set(0, 26, 10); // Hinge point above quay face

    // Boom girder extending 34m out over vessel bay
    const boomGeom = new THREE.BoxGeometry(3.2, 2.8, 38);
    const boom = new THREE.Mesh(boomGeom, this.craneSteelMat);
    boom.position.set(0, 0, 19);
    boom.castShadow = true;
    boomPivot.add(boom);

    // 4. Kinematic Rolling Trolley
    const trolleyGroup = new THREE.Group();
    const trolleyGeom = new THREE.BoxGeometry(4, 1.8, 4);
    const trolley = new THREE.Mesh(trolleyGeom, this.craneSteelMat);
    trolleyGroup.add(trolley);

    // Operator cab suspended under trolley
    const cabGeom = new THREE.BoxGeometry(2.2, 2.4, 2.5);
    const cab = new THREE.Mesh(cabGeom, this.craneCabMat);
    cab.position.set(0, -2, 0);
    trolleyGroup.add(cab);

    // 5. Spreader on Steel Hoist Cables
    const spreaderGroup = new THREE.Group();
    const spreaderGeom = new THREE.BoxGeometry(6.4, 1.2, 2.6);
    const spreader = new THREE.Mesh(spreaderGeom, this.spreaderMat);
    spreaderGroup.add(spreader);

    // 4 Hoist wire cables
    const cableGeom = new THREE.CylinderGeometry(0.04, 0.04, 1, 4);
    const cablePositions = [[-2.8, 0, -1], [2.8, 0, -1], [-2.8, 0, 1], [2.8, 0, 1]];
    const cableMeshes = [];
    cablePositions.forEach(cp => {
      const cMesh = new THREE.Mesh(cableGeom, this.cableMat);
      spreaderGroup.add(cMesh);
      cableMeshes.push({ mesh: cMesh, offset: cp });
    });

    trolleyGroup.add(spreaderGroup);
    boomPivot.add(trolleyGroup);
    craneGroup.add(boomPivot);

    // Base position along quay rails
    const defaultX = 15 + (index * 42);
    craneGroup.position.set(defaultX, 0, 0);

    return {
      id: craneData.id,
      group: craneGroup,
      boomPivot,
      trolleyGroup,
      spreaderGroup,
      cableMeshes,
      beacon,
      data: craneData,
      cycleTime: 0,
      cycleDuration: 7.0 // 7-second realistic discharge cycle
    };
  }

  updateCranes(cranesData) {
    (cranesData || []).forEach((c, i) => {
      let cObj = this.cranes.get(c.id);
      if (!cObj) {
        cObj = this.createCraneMesh(c, i);
        this.group.add(cObj.group);
        this.cranes.set(c.id, cObj);
      }
      cObj.data = c;

      // Update beacon status visual
      if (c.status === 'Active') {
        cObj.beacon.material = this.activeBeaconMat;
      } else if (c.status === 'Maintenance') {
        cObj.beacon.material = this.maintBeaconMat;
      } else {
        cObj.beacon.material = this.activeBeaconMat;
      }
    });
  }

  update(dt, timeSec) {
    for (const cObj of this.cranes.values()) {
      const status = cObj.data.status;

      if (status === 'Active') {
        // Boom lowered horizontal over ship
        cObj.boomPivot.rotation.x = 0;

        // Kinematic 7-second Discharge Animation Cycle:
        // 0.0 - 0.3: Trolley rolls out over ship bay (Z: 10 -> 32)
        // 0.3 - 0.45: Spreader lowers down to ship deck (Y: -3 -> -18)
        // 0.45 - 0.55: Lock twistlocks & hoist container up (Y: -18 -> -6)
        // 0.55 - 0.8: Trolley travels back over quay lane (Z: 32 -> 6)
        // 0.8 - 1.0: Spreader lowers container onto chassis (Y: -6 -> -21)
        cObj.cycleTime = (cObj.cycleTime + dt) % cObj.cycleDuration;
        const phase = cObj.cycleTime / cObj.cycleDuration;

        let trolleyZ = 18;
        let spreaderY = -8;

        if (phase < 0.3) {
          const t = phase / 0.3;
          trolleyZ = 8 + t * 24; // Rolling out
          spreaderY = -8;
        } else if (phase < 0.45) {
          trolleyZ = 32;
          const t = (phase - 0.3) / 0.15;
          spreaderY = -8 - t * 10; // Lowering to ship
        } else if (phase < 0.55) {
          trolleyZ = 32;
          const t = (phase - 0.45) / 0.1;
          spreaderY = -18 + t * 11; // Hoisting container
        } else if (phase < 0.8) {
          const t = (phase - 0.55) / 0.25;
          trolleyZ = 32 - t * 26; // Travelling back to quay
          spreaderY = -7;
        } else {
          trolleyZ = 6;
          const t = (phase - 0.8) / 0.2;
          spreaderY = -7 - t * 14; // Lowering to tractor
        }

        cObj.trolleyGroup.position.z = trolleyZ;
        cObj.spreaderGroup.position.y = spreaderY;

        // Scale hoist cables
        const cableLength = Math.max(1, -spreaderY);
        cObj.cableMeshes.forEach(cm => {
          cm.mesh.scale.set(1, cableLength, 1);
          cm.mesh.position.set(cm.offset[0], cableLength * 0.5, cm.offset[2]);
        });
      } else if (status === 'Maintenance') {
        // Boom raised up at 45 deg, beacon flashing red
        cObj.boomPivot.rotation.x = -Math.PI / 4.2;
        cObj.trolleyGroup.position.z = 6;
        cObj.spreaderGroup.position.y = -6;
        const flash = (Math.sin(timeSec * 8) > 0);
        cObj.beacon.visible = flash;
      } else {
        // Idle: boom raised at 45 degrees, beacon steady green
        cObj.boomPivot.rotation.x = -Math.PI / 4.2;
        cObj.trolleyGroup.position.z = 6;
        cObj.spreaderGroup.position.y = -6;
        cObj.beacon.visible = true;
      }
    }
  }

  getCraneByMesh(mesh) {
    let curr = mesh;
    while (curr && curr.parent) {
      if (curr.name && curr.name.startsWith('crane_')) {
        const id = curr.name.replace('crane_', '');
        const obj = this.cranes.get(id);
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
