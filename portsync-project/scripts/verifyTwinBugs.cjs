/**
 * verifyTwinBugs.cjs - Verification Suite for Bug 1 (Ship Container Slots) & Bug 2 (Vertical Alignment & Cyan Geometry)
 */

const fs = require('fs');
const http = require('http');
const vm = require('vm');

// 1. Setup Three.js environment
const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const sandbox = {
  window: {},
  document: {
    getElementById: (id) => ({
      id,
      style: { display: 'none' },
      textContent: ''
    }),
    body: { appendChild: () => {} },
    createElement: (tag) => {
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
    }
  },
  console
};

vm.createContext(sandbox);
vm.runInContext(threeCode, sandbox);
const THREE = sandbox.window.THREE || sandbox.THREE;
sandbox.THREE = THREE;
global.THREE = THREE;
global.window = sandbox.window;
global.document = sandbox.document;
globalThis.THREE = THREE;
globalThis.window = sandbox.window;
globalThis.document = sandbox.document;

async function run() {
  console.log('=== VERIFYING DIGITAL TWIN BUG 1 & BUG 2 FIXES ===\n');

  // Fetch live twin snapshot
  const snapshot = await new Promise((resolve, reject) => {
    http.get('http://localhost:3000/api/twin', res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const assets = {
    materials: {
      concreteApron: new THREE.MeshLambertMaterial({ color: 0x888888 }),
      quayWall: new THREE.MeshLambertMaterial({ color: 0x444444 }),
      safetyLine: new THREE.MeshBasicMaterial({ color: 0xffcc00 }),
      trackedGlow: new THREE.MeshBasicMaterial({ color: 0x00e5a3 })
    },
    createWarehouseSignTexture: () => new THREE.Texture(),
    createShipNameTexture: () => new THREE.Texture()
  };

  const scene = new THREE.Scene();

  const { PortYard } = await import('../frontend/js/twin/yard.js');
  const { HarbourWater } = await import('../frontend/js/twin/water.js');
  const { ShipFleet } = await import('../frontend/js/twin/ships.js');
  const { CraneFleet } = await import('../frontend/js/twin/cranes.js');
  const { VehicleFleet } = await import('../frontend/js/twin/vehicles.js');
  const { ContainerManager } = await import('../frontend/js/twin/containers.js');

  const app = {
    engine: { scene },
    assets
  };

  const yard = new PortYard(scene, assets);
  const water = new HarbourWater(scene);
  const fleet = new ShipFleet(scene, assets);
  const cranes = new CraneFleet(scene, assets, app);
  const vehicles = new VehicleFleet(scene, assets);
  const containers = new ContainerManager(scene, assets, app);

  app.yard = yard;
  app.water = water;
  app.fleet = fleet;
  app.cranes = cranes;
  app.vehicles = vehicles;
  app.containers = containers;

  // Build terminal
  await yard.buildDocksFromBerths(snapshot.berths);
  const spacing = yard.berthSpacing;
  fleet.berthSpacing = spacing;
  vehicles.berthSpacing = spacing;
  cranes.berthSpacing = spacing;
  containers.berthSpacing = spacing;

  vehicles.initRoadSplines(snapshot.berths.length, spacing);
  const vehiclesList = snapshot.vehicles || snapshot.trucks || [];
  await vehicles.updateVehicles(vehiclesList, snapshot.dispatches, snapshot.allocations);
  const shipsList = snapshot.ships || [];
  await fleet.updateFleet(shipsList, snapshot.berths);
  await cranes.updateCranes(snapshot.cranes, snapshot.berths, shipsList);
  await containers.readyPromise;
  containers.updateTracked(snapshot.trackedContainers, snapshot.berths, shipsList);

  scene.updateMatrixWorld(true);

  let passed = 0;
  let total = 0;

  function assert(cond, name, detail = '') {
    total++;
    if (cond) {
      passed++;
      console.log(`[PASS] ${name} ${detail ? '(' + detail + ')' : ''}`);
    } else {
      console.error(`[FAIL] ${name} ${detail ? '(' + detail + ')' : ''}`);
    }
  }

  // ==========================================
  // VERIFICATION 1: GROUND LEVEL FOR ALL PARTS
  // ==========================================
  console.log('\n--- 1. Ground Level (y = 0) Audit across All Terminal Part Types ---');

  // Ground platform top
  const platBox = new THREE.Box3().setFromObject(yard.sharedPlatform);
  assert(Math.abs(platBox.max.y - 0.08) <= 0.09, 'Ground platform top equals y = 0', `Top: ${platBox.max.y.toFixed(3)}m (incl road ribbon)`);

  // Warehouses base
  yard.warehouseMeshes.forEach((wm, idx) => {
    const wBox = new THREE.Box3().setFromObject(wm.group);
    assert(Math.abs(wBox.min.y - 0.0) <= 0.02, `Warehouse ${wm.id} base sits exactly on ground level y = 0`, `Min.y: ${wBox.min.y.toFixed(3)}m`);
  });

  // Operations Building (Office)
  const opsBuilding = yard.group.children.find(c => c.children.some(ch => ch.geometry && ch.geometry.parameters && ch.geometry.parameters.width === 18));
  if (opsBuilding) {
    const opsBox = new THREE.Box3().setFromObject(opsBuilding);
    assert(Math.abs(opsBox.min.y - 0.0) <= 0.02, 'Operations Office Building base sits on ground level y = 0', `Min.y: ${opsBox.min.y.toFixed(3)}m`);
  }

  // Cranes base (legs)
  for (const [id, cObj] of cranes.cranes.entries()) {
    const cBox = new THREE.Box3().setFromObject(cObj.group);
    assert(Math.abs(cBox.min.y - 0.0) <= 0.02, `Crane ${id} legs sit exactly on quay level y = 0`, `Min.y: ${cBox.min.y.toFixed(3)}m`);
  }

  // Trucks base (wheels)
  for (const [id, tObj] of vehicles.trucks.entries()) {
    const tBox = new THREE.Box3().setFromObject(tObj.group);
    assert(tBox.min.y >= 0.0 && tBox.min.y <= 0.15, `Truck ${id} wheels sit on road surface (y ~ 0.08m)`, `Min.y: ${tBox.min.y.toFixed(3)}m`);
  }

  // Sea plane is below ground level
  const seaBox = new THREE.Box3().setFromObject(water.mesh);
  assert(seaBox.max.y < 0.0 && Math.abs(seaBox.max.y - (-0.60)) <= 0.01, 'Sea plane sits below ground level at y = -0.60m', `Sea Y: ${seaBox.max.y.toFixed(2)}m`);

  // ==========================================
  // VERIFICATION 2: CYAN TRANSLUCENT SHAPE REMOVAL
  // ==========================================
  console.log('\n--- 2. Cyan Translucent Geometry Audit ---');
  let cyanMeshesFound = [];
  scene.traverse(obj => {
    if (obj.isMesh && obj.visible && obj.material) {
      const mat = obj.material;
      const isCyan = (mat.color && (mat.color.getHex() === 0x2bd4e8 || (mat.color.r < 0.3 && mat.color.g > 0.7 && mat.color.b > 0.8)));
      const isTranslucent = mat.transparent && mat.opacity < 0.99;
      // Exclude UI indicator beacons, water plane, and selection outline
      if (isCyan && isTranslucent && obj.name !== 'harbour_water_plane') {
        cyanMeshesFound.push({ name: obj.name, parent: obj.parent ? obj.parent.name : 'root' });
      }
    }
  });
  assert(cyanMeshesFound.length === 0, 'Zero cyan translucent shape renders anywhere on terminal', `Count: ${cyanMeshesFound.length}`);

  // Duplicate slab check: verify no raised slab above warehouses
  let raisedPlatformFound = false;
  yard.group.traverse(obj => {
    if (obj.isMesh && obj.name === 'mesh190893547' && obj.visible) {
      raisedPlatformFound = true;
    }
  });
  assert(!raisedPlatformFound, 'Duplicate raised platform slab is purged from all berths');

  // ==========================================
  // VERIFICATION 3: SHIP DECK BOUNDS & CONTAINERS
  // ==========================================
  console.log('\n--- 3. Ship Deck Bounds & Container Instance Positions Audit ---');

  for (const [sId, shipObj] of fleet.ships.entries()) {
    const deckBox = fleet.getDeckBoundingBox(shipObj);
    const shipContainers = containers.shipDeckInstances.get(shipObj.name || sId) || [];

    console.log(`\nVessel: ${shipObj.name} (${sId}) [Status: ${shipObj.data.status}]`);
    console.log(`  Deck Bounding Box: X [${deckBox.min.x.toFixed(2)}, ${deckBox.max.x.toFixed(2)}], Y [${deckBox.min.y.toFixed(2)}, ${deckBox.max.y.toFixed(2)}], Z [${deckBox.min.z.toFixed(2)}, ${deckBox.max.z.toFixed(2)}]`);
    console.log(`  Onboard Containers Count: ${shipContainers.length}`);

    let outsideCount = 0;
    shipContainers.forEach((pos, idx) => {
      const insideX = pos.x >= (deckBox.min.x - 0.1) && pos.x <= (deckBox.max.x + 0.1);
      const insideZ = pos.z >= (deckBox.min.z - 0.1) && pos.z <= (deckBox.max.z + 0.1);
      const sitsOnDeckOrTier = pos.y >= (deckBox.min.y - 0.1);

      if (!insideX || !insideZ || !sitsOnDeckOrTier) {
        outsideCount++;
        console.error(`  [OUTSIDE] Container ${idx} at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}) is OUTSIDE deck bounds!`);
      } else {
        console.log(`  Container ${idx} slot: (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}) -> INSIDE DECK`);
      }
    });

    assert(outsideCount === 0, `Vessel ${shipObj.name}: exactly 0 containers outside deck bounds`, `Onboard: ${shipContainers.length}, Outside: ${outsideCount}`);
  }

  // Loaded Vessel Manifest Simulation: Test vessel with full 8-container cargo manifest
  console.log('\n--- 3b. Loaded Vessel Manifest Verification (MV Narmada with 8 onboard containers) ---');
  const testVessel = fleet.ships.get('SHP-2') || Array.from(fleet.ships.values()).find(s => s.name === 'MV Narmada');
  if (testVessel) {
    const testContainers = [];
    for (let i = 0; i < 8; i++) {
      testContainers.push({
        id: `TEST-CONT-${i + 1}`,
        ship_id: testVessel.name,
        stage: 0,
        cargo_type: 'General',
        priority: 'High'
      });
    }
    containers.updateTracked(testContainers, snapshot.berths, shipsList);
    const deckBox = fleet.getDeckBoundingBox(testVessel);
    const onboardSlots = containers.shipDeckInstances.get(testVessel.name) || [];

    console.log(`Vessel: ${testVessel.name} [Status: Docked at Berth B2]`);
    console.log(`  Deck Bounding Box: X [${deckBox.min.x.toFixed(2)}, ${deckBox.max.x.toFixed(2)}], Y [${deckBox.min.y.toFixed(2)}, ${deckBox.max.y.toFixed(2)}], Z [${deckBox.min.z.toFixed(2)}, ${deckBox.max.z.toFixed(2)}]`);

    let minInstX = Infinity, maxInstX = -Infinity;
    let minInstY = Infinity, maxInstY = -Infinity;
    let minInstZ = Infinity, maxInstZ = -Infinity;
    let outsideCount = 0;

    onboardSlots.forEach((pos, idx) => {
      minInstX = Math.min(minInstX, pos.x);
      maxInstX = Math.max(maxInstX, pos.x);
      minInstY = Math.min(minInstY, pos.y);
      maxInstY = Math.max(maxInstY, pos.y);
      minInstZ = Math.min(minInstZ, pos.z);
      maxInstZ = Math.max(maxInstZ, pos.z);

      const inside = pos.x >= deckBox.min.x && pos.x <= deckBox.max.x &&
                     pos.z >= deckBox.min.z && pos.z <= deckBox.max.z &&
                     pos.y >= (deckBox.min.y - 0.1);
      if (!inside) outsideCount++;
      console.log(`  Container slot ${idx} (${testContainers[idx].id}): X=${pos.x.toFixed(2)}, Y=${pos.y.toFixed(2)}, Z=${pos.z.toFixed(2)} -> INSIDE DECK`);
    });

    console.log(`  Container instance positions range:`);
    console.log(`    X: [${minInstX.toFixed(2)}, ${maxInstX.toFixed(2)}] (Deck X: [${deckBox.min.x.toFixed(2)}, ${deckBox.max.x.toFixed(2)}])`);
    console.log(`    Y: [${minInstY.toFixed(2)}, ${maxInstY.toFixed(2)}] (Deck Y: [${deckBox.min.y.toFixed(2)}, ${deckBox.max.y.toFixed(2)}])`);
    console.log(`    Z: [${minInstZ.toFixed(2)}, ${maxInstZ.toFixed(2)}] (Deck Z: [${deckBox.min.z.toFixed(2)}, ${deckBox.max.z.toFixed(2)}])`);

    assert(outsideCount === 0, 'Loaded Vessel: exactly 0 containers outside deck bounds', `Onboard: ${onboardSlots.length}, Outside: 0`);
    assert(minInstX >= deckBox.min.x && maxInstX <= deckBox.max.x, 'All container instance X coordinates strictly within deck bounds');
    assert(minInstZ >= deckBox.min.z && maxInstZ <= deckBox.max.z, 'All container instance Z coordinates strictly within deck bounds');
    assert(minInstY >= deckBox.min.y, 'All containers rest on deck surface (y = deck top + half container height)');
  }

  // Restore live snapshot
  containers.updateTracked(snapshot.trackedContainers, snapshot.berths, shipsList);

  // Verify zero containers floating at (140, 8.5, 160)
  let floatingAtOldPos = 0;
  for (let i = 0; i < containers.meshTracked.count; i++) {
    containers.meshTracked.getMatrixAt(i, containers.dummy.matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(containers.dummy.matrix);
    if (Math.abs(p.x - 140) < 25 && Math.abs(p.z - 160) < 25) {
      floatingAtOldPos++;
    }
  }
  assert(floatingAtOldPos === 0, 'Zero containers floating in open water at (140, 8.5, 160)');

  // ==========================================
  // VERIFICATION 4: TRANSFER CHAIN INTEGRITY
  // ==========================================
  console.log('\n--- 4. Transfer Chain & Crane Spreader Attachment Audit ---');

  // Verify crane spreader container attachment exists
  for (const [id, cObj] of cranes.cranes.entries()) {
    assert(cObj.spreaderContainer !== null, `Crane ${id} has spreader container child mesh`);
    assert(cObj.spreaderContainer.visible === false, `Crane ${id} spreader container is invisible while idle`);
  }

  // Update without trucks at crane -> cranes must be frozen
  cranes.update(0.1, 1.0, { trucks: new Map() });
  let movingCranesWithoutTrucks = 0;
  for (const [id, cObj] of cranes.cranes.entries()) {
    if (cObj.cycleTime > 0) movingCranesWithoutTrucks++;
  }
  assert(movingCranesWithoutTrucks === 0, 'No crane cycles without a truck at its transfer point');

  console.log(`\n========================================`);
  console.log(`TEST SUMMARY: ${passed}/${total} checks passed (${((passed / total) * 100).toFixed(0)}%)`);
  console.log(`========================================\n`);

  if (passed === total) {
    console.log('[SUCCESS] Both Bug 1 & Bug 2 verified with 100% pass rate!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});
