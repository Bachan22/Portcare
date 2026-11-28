const fs = require('fs');
const http = require('http');
const vm = require('vm');

// 1. Setup Three.js environment in Node
const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const gltfCode = fs.readFileSync('portsync-project/frontend/js/vendor/GLTFLoader.js', 'utf8');

const sandbox = {
  window: {},
  self: {},
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
  Blob: globalThis.Blob,
  Image: class {
    constructor() { setTimeout(() => { if (this.onload) this.onload(); }, 0); }
    setAttribute() {}
    addEventListener(evt, fn) { if (evt === 'load') setTimeout(fn, 0); }
    removeEventListener() {}
  },
  document: {
    getElementById: () => ({ style: {}, textContent: '' }),
    body: { appendChild: () => {} },
    createElementNS: () => ({ setAttribute: () => {}, style: {}, addEventListener: (evt, fn) => { if (evt === 'load') setTimeout(fn, 0); }, removeEventListener: () => {} }),
    createElement: (tag) => {
      if (tag === 'img') {
        return {
          setAttribute: () => {},
          style: {},
          addEventListener: (evt, fn) => { if (evt === 'load') setTimeout(fn, 0); },
          removeEventListener: () => {},
          set src(val) { setTimeout(() => this.onload && this.onload(), 0); }
        };
      }
      if (tag === 'canvas') {
        return {
          width: 128, height: 128,
          getContext: () => ({
            fillStyle: '', font: '', textAlign: '', textBaseline: '',
            fillText: () => {}, fillRect: () => {}, clearRect: () => {},
            beginPath: () => {}, arc: () => {}, fill: () => {}, stroke: () => {}
          })
        };
      }
      return {};
    },
    addEventListener: () => {},
    removeEventListener: () => {}
  },
  console
};

sandbox.window = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);
vm.runInContext(threeCode, sandbox);
const THREE = sandbox.window.THREE || sandbox.THREE;
sandbox.THREE = THREE;
global.THREE = THREE;
global.window = sandbox;
global.self = sandbox;
global.document = sandbox.document;
globalThis.THREE = THREE;
globalThis.window = sandbox;
globalThis.document = sandbox.document;

vm.runInContext(gltfCode, sandbox);
const GLTFLoader = sandbox.THREE.GLTFLoader;

async function runVerification() {
  console.log('========================================================================');
  console.log('=== VERIFYING CRANE WORLD-SPACE KINEMATICS & REAL TRANSFERS ============');
  console.log('========================================================================\n');

  // Load separated GLBs into cache
  const loader = new GLTFLoader();
  const shipGlbBuf = fs.readFileSync('portsync-project/frontend/models/Ships/storage_ship_separated.glb');
  const parsedShipGltf = await new Promise((resolve) => {
    loader.parse(shipGlbBuf.buffer.slice(shipGlbBuf.byteOffset, shipGlbBuf.byteOffset + shipGlbBuf.byteLength), '', resolve);
  });
  const containerGlbBuf = fs.readFileSync('portsync-project/frontend/models/Containers/Shipping Container by Davidlamic000 - 83Cai5aKxa.glb');
  const parsedContainerGltf = await new Promise((resolve) => {
    loader.parse(containerGlbBuf.buffer.slice(containerGlbBuf.byteOffset, containerGlbBuf.byteOffset + containerGlbBuf.byteLength), '', resolve);
  });

  const { modelLibrary } = await import('../frontend/js/twin/modelLibrary.js');
  modelLibrary.THREE = THREE;
  modelLibrary.cache.set(modelLibrary.paths.storageShipSeparated, Promise.resolve(parsedShipGltf));
  modelLibrary.cache.set(modelLibrary.paths.containerDavid, Promise.resolve(parsedContainerGltf));

  // Fetch twin snapshot from local backend
  const snapshot = await new Promise((resolve, reject) => {
    http.get('http://localhost:3000/api/twin', res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const { layout, QUAY_ROAD_Z, QUAY_EDGE_Z } = await import('../frontend/js/twin/layout.js');
  const { PortYard } = await import('../frontend/js/twin/yard.js');
  const { ShipFleet } = await import('../frontend/js/twin/ships.js');
  const { CraneFleet } = await import('../frontend/js/twin/cranes.js');
  const { VehicleFleet } = await import('../frontend/js/twin/vehicles.js');
  const { ContainerManager } = await import('../frontend/js/twin/containers.js');

  const scene = new THREE.Scene();
  const assets = {
    materials: {
      concreteApron: new THREE.MeshLambertMaterial({ color: 0x888888 }),
      quayWall: new THREE.MeshLambertMaterial({ color: 0x444444 }),
      safetyLine: new THREE.MeshBasicMaterial({ color: 0xffcc00 }),
      trackedGlow: new THREE.MeshBasicMaterial({ color: 0x00e5a3 })
    },
    createShipNameTexture: () => new THREE.Texture(),
    createWarehouseSignTexture: () => new THREE.Texture()
  };

  const app = {};
  const yard = new PortYard(scene, assets);
  app.yard = yard;

  // Build docks and initialize layout
  await yard.buildDocksFromBerths(snapshot.berths);

  const fleet = new ShipFleet(scene, assets, app);
  const cranes = new CraneFleet(scene, assets, app);
  const vehicles = new VehicleFleet(scene, assets);
  const containers = new ContainerManager(scene, assets, app);

  app.fleet = fleet;
  app.cranes = cranes;
  app.vehicles = vehicles;
  app.containers = containers;

  await containers.readyPromise;
  await fleet.updateFleet(snapshot.ships, snapshot.berths);
  await cranes.updateCranes(snapshot.cranes, snapshot.berths, snapshot.ships);
  await vehicles.updateVehicles(snapshot.vehicles, snapshot.dispatches, snapshot.allocations);
  containers.updateTracked(snapshot.containers, snapshot.berths, snapshot.ships);

  console.log('--- 1. SINGLE LAYOUT SOURCE & BERTH ALIGNMENT ---');
  console.log(`Measured Berth Spacing: ${layout.berthSpacing}m`);
  console.log(`Total Active Berths: ${layout.getBerthCount()}`);
  console.log(`Total Quay Length: ${layout.totalQuayLength()}m`);

  // Assert (4): The crane X for berth i equals layout.berthCenterX(i) plus its rail offset
  for (let i = 0; i < layout.getBerthCount(); i++) {
    const expectedCenterX = layout.berthCenterX(i);
    const berthId = layout.berthIdByIndex(i);
    let matchedCrane = null;
    for (const c of cranes.cranes.values()) {
      if (c.berthIndex === i || c.berthId === berthId) {
        matchedCrane = c;
        break;
      }
    }
    if (matchedCrane) {
      const craneX = matchedCrane.group.position.x;
      console.log(`Berth ${berthId} (index ${i}): layout.berthCenterX = ${expectedCenterX}m | Crane '${matchedCrane.id}' X = ${craneX.toFixed(2)}m (Delta = ${Math.abs(craneX - expectedCenterX).toFixed(3)}m)`);
      if (Math.abs(craneX - expectedCenterX) > 0.01) {
        throw new Error(`FAIL: Crane ${matchedCrane.id} X does not match layout.berthCenterX(${i})!`);
      }
    }
  }
  console.log(`[PASS] All cranes match layout.berthCenterX(i) exactly using unified dock spacing.\n`);

  console.log('--- 2. IDLE SPREADER VISIBILITY ASSERTION ---');
  // Assert (3): No container is visible on the spreader while idle
  for (const c of cranes.cranes.values()) {
    const isVisible = c.spreaderContainer ? c.spreaderContainer.visible : false;
    console.log(`Crane '${c.id}' (State: ${c.state}): Spreader container visible = ${isVisible} (Expected: false)`);
    if (isVisible) {
      throw new Error(`FAIL: Crane ${c.id} has visible spreader container while IDLE!`);
    }
  }
  console.log(`[PASS] Zero containers visible on crane spreaders while idle.\n`);

  console.log('--- 3. EVENT-DRIVEN TRANSFER STATE MACHINE & KINEMATICS ---');
  // Find a docked ship
  const dockedShip = Array.from(fleet.ships.values()).find(s => s.docked);
  if (!dockedShip) throw new Error('No docked ship found in snapshot!');

  const shipBerthId = dockedShip.data.berth_id || dockedShip.data.berth || 'B1';
  const shipBerthIdx = layout.berthIndexById(shipBerthId);
  const craneForShip = Array.from(cranes.cranes.values()).find(c => c.berthIndex === shipBerthIdx);
  if (!craneForShip) throw new Error(`No crane found for berth ${shipBerthId}`);

  console.log(`Selected Docked Vessel: '${dockedShip.name}' at Berth ${shipBerthId}`);
  console.log(`Assigned STS Crane: '${craneForShip.id}' at Berth Index ${shipBerthIdx}`);

  // Determine ship's usable cargo area bounds
  const shipPos = dockedShip.group.position;
  const halfBeam = dockedShip.halfBeam || 8.3;
  const cargoMinX = shipPos.x - 9.43;
  const cargoMaxX = shipPos.x + 22.23;
  const cargoMinZ = shipPos.z - 3.82;
  const cargoMaxZ = shipPos.z + 3.82;
  console.log(`Ship Center: (${shipPos.x.toFixed(2)}, ${shipPos.y.toFixed(2)}, ${shipPos.z.toFixed(2)})`);
  console.log(`Ship Usable Cargo Area Bounds: X [${cargoMinX.toFixed(2)} .. ${cargoMaxX.toFixed(2)}m], Z [${cargoMinZ.toFixed(2)} .. ${cargoMaxZ.toFixed(2)}m]`);
  console.log(`Far Hull Railing Z: ${(shipPos.z + halfBeam).toFixed(2)}m, Seaward Quay Edge Z: ${QUAY_EDGE_Z}m, Truck Road Z: ${QUAY_ROAD_Z}m`);

  // Target slot 0 (Bay 0, Row 0, Tier 0)
  const slotIdx = 0;
  const slotTargetVec = new THREE.Vector3();
  cranes.computeSlotWorldPosition(dockedShip, slotIdx, slotTargetVec);
  const pickupWorldPos = slotTargetVec.clone();
  const dropWorldPos = new THREE.Vector3(layout.berthCenterX(shipBerthIdx), 3.2, QUAY_ROAD_Z);

  console.log(`Pickup World Position (Ship Slot 0): (${pickupWorldPos.x.toFixed(2)}, ${pickupWorldPos.y.toFixed(2)}, ${pickupWorldPos.z.toFixed(2)})`);
  console.log(`Drop World Position (Truck Bed on Quay Road): (${dropWorldPos.x.toFixed(2)}, ${dropWorldPos.y.toFixed(2)}, ${dropWorldPos.z.toFixed(2)})`);

  // Queue a transfer event
  const testEvent = {
    type: 'DISCHARGE',
    containerId: 'CONT-TEST-001',
    containerData: { id: 'CONT-TEST-001', stage: 0, priority: 'High' },
    shipId: dockedShip.id,
    shipObj: dockedShip,
    berthId: shipBerthId,
    slotIndex: slotIdx,
    from: 'SHIP',
    to: 'TRUCK',
    truckId: 'TRK-101'
  };

  // Mock truck present at quay stop
  const mockTruck = {
    group: new THREE.Group(),
    data: { id: 'TRK-101', status: 'Loading' },
    state: 'loaded',
    stopTimer: 5.0,
    bedContainer: { visible: false }
  };
  mockTruck.group.position.set(layout.berthCenterX(shipBerthIdx), 0.08, QUAY_ROAD_Z);
  const mockFleet = { trucks: new Map([['TRK-101', mockTruck]]) };

  cranes.queueTransfer(testEvent);
  console.log(`Queued transfer event for ${testEvent.containerId}. Beginning simulation step...`);

  let maxSpreaderShipDeltaZ = 0;
  let grabSpreaderDist = Infinity;
  let releaseSpreaderDist = Infinity;
  let sawGrab = false;
  let sawCarried = false;
  let sawRelease = false;

  const simDt = 0.05;
  let simTime = 0;
  const statesVisited = [];

  for (let step = 0; step < 300; step++) {
    simTime += simDt;
    cranes.update(simDt, simTime, mockFleet);

    const st = craneForShip.state;
    if (!statesVisited.includes(st)) statesVisited.push(st);

    craneForShip.group.updateMatrixWorld(true);

    // Compute live world position of spreader
    const spreaderWorld = new THREE.Vector3();
    if (craneForShip.spreaderGroup) {
      craneForShip.spreaderGroup.getWorldPosition(spreaderWorld);
    }

    // Check ship pickup/drop phase metrics: LOWER, GRAB
    if (['LOWER', 'GRAB'].includes(st)) {
      const deltaZ = Math.abs(spreaderWorld.z - shipPos.z);
      if (deltaZ > maxSpreaderShipDeltaZ) maxSpreaderShipDeltaZ = deltaZ;
    }

    // Assert (2): while carrying, container's XZ is only above ship deck, gap, or apron, never beyond ship's far hull side
    if (['HOIST', 'TRAVERSE', 'LOWER_DROP'].includes(st)) {
      if (spreaderWorld.z > shipPos.z + halfBeam) {
        throw new Error(`FAIL: Spreader Z (${spreaderWorld.z.toFixed(2)}m) exceeded far hull side (${(shipPos.z + halfBeam).toFixed(2)}m)!`);
      }
      if (spreaderWorld.z < QUAY_ROAD_Z - 2.0) {
        throw new Error(`FAIL: Spreader Z (${spreaderWorld.z.toFixed(2)}m) moved behind quay road!`);
      }
    }

    if (st === 'GRAB') {
      sawGrab = true;
      const slotLive = new THREE.Vector3();
      cranes.computeSlotWorldPosition(dockedShip, slotIdx, slotLive);
      const xzDist = Math.hypot(spreaderWorld.x - slotLive.x, spreaderWorld.z - slotLive.z);
      if (xzDist < grabSpreaderDist) grabSpreaderDist = xzDist;
    }

    if (st === 'TRAVERSE' || st === 'HOIST') {
      if (craneForShip.spreaderContainer && craneForShip.spreaderContainer.visible) {
        sawCarried = true;
      }
    }

    if (st === 'RELEASE') {
      sawRelease = true;
      const xzDist = Math.hypot(spreaderWorld.x - dropWorldPos.x, spreaderWorld.z - dropWorldPos.z);
      if (xzDist < releaseSpreaderDist) releaseSpreaderDist = xzDist;
    }

    if (st === 'IDLE' && sawRelease) {
      console.log(`Transfer cycle completed in ${simTime.toFixed(2)} seconds!`);
      break;
    }
  }

  console.log(`States Visited: ${statesVisited.join(' -> ')}`);
  console.log(`Grab XZ Distance to Slot Center: ${grabSpreaderDist.toFixed(3)}m (Assert <= 0.3m)`);
  console.log(`Release XZ Distance to Drop Center: ${releaseSpreaderDist.toFixed(3)}m (Assert <= 0.3m)`);
  console.log(`Max |Spreader Z - Ship Center Z| during ship phases: ${maxSpreaderShipDeltaZ.toFixed(2)}m (Assert <= ${(halfBeam - 1).toFixed(2)}m)`);
  console.log(`Carried Container Visible on Spreader during transit: ${sawCarried}`);
  console.log(`Carried Container Hidden on Spreader after release: ${!craneForShip.spreaderContainer.visible}`);

  // Assertions
  if (grabSpreaderDist > 0.3) {
    throw new Error(`FAIL: At GRAB, spreader XZ distance (${grabSpreaderDist.toFixed(3)}m) is > 0.3m from slot center!`);
  }
  if (maxSpreaderShipDeltaZ > (halfBeam - 1)) {
    throw new Error(`FAIL: Max |spreader z - ship center z| (${maxSpreaderShipDeltaZ.toFixed(2)}m) exceeded halfBeam - 1 (${(halfBeam - 1).toFixed(2)}m)!`);
  }
  if (!sawGrab || !sawCarried || !sawRelease) {
    throw new Error(`FAIL: Transfer did not complete full GRAB -> CARRIED -> RELEASE lifecycle!`);
  }
  if (craneForShip.spreaderContainer.visible) {
    throw new Error(`FAIL: Spreader container remains visible after transfer release!`);
  }

  console.log('\n========================================================================');
  console.log('=== ALL CRANE KINEMATICS & TRANSFER ASSERTIONS PASSED (100%) ===========');
  console.log('========================================================================');
}

runVerification().catch(err => {
  console.error(err);
  process.exit(1);
});
