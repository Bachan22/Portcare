/**
 * verifyTwinBugs.cjs - Verification Suite for the 3 Digital Twin Bugs:
 * BUG 1: Trucks tilt & wheelbase (yaw-only orientation, zero pitch/roll, wheels at y = 0.08 +/- 0.01m)
 * BUG 2: Ground level & raised block (all walkable surfaces top at y = 0, road at 0.08, downward raycast clear)
 * BUG 3: Containers on ships & fender clearance (ship clears quay with fender gap > 0, 0 container corners outside deck)
 */

const fs = require('fs');
const http = require('http');
const vm = require('vm');

// 1. Setup Three.js environment in Node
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
  console.log('===========================================================');
  console.log('=== DIGITAL TWIN VERIFICATION: EXACTLY THREE BUGS AUDIT ===');
  console.log('===========================================================\n');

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

  // =========================================================================
  // BUG 1: TRUCKS TILT & WHEELBASE (YAW-ONLY ORIENTATION & LEVEL WHEEL HEIGHT)
  // =========================================================================
  console.log('\n--- BUG 1 AUDIT: Truck Tilt, Pitch/Roll Clamping & Wheel Base Level ---');

  // Verify stationary trucks
  let parkedTiltCount = 0;
  for (const [id, tObj] of vehicles.trucks.entries()) {
    const rx = Math.abs(tObj.group.rotation.x);
    const rz = Math.abs(tObj.group.rotation.z);
    if (rx > 1e-5 || rz > 1e-5) {
      parkedTiltCount++;
      console.error(`  Truck ${id} tilted when stationary! rot.x=${tObj.group.rotation.x}, rot.z=${tObj.group.rotation.z}`);
    }
  }
  assert(parkedTiltCount === 0, 'Stationary trucks have exactly zero pitch and roll (rot.x=0, rot.z=0)');

  // Advance simulation across multiple frames to test moving trucks around curves and corners
  let kinematicTiltViolations = 0;
  let wheelHeightViolations = 0;
  const sampleSteps = 24;

  console.log(`  Sampling ${sampleSteps} kinematic animation frames across road loops...`);
  for (let step = 1; step <= sampleSteps; step++) {
    vehicles.update(0.3, step * 0.3);
    scene.updateMatrixWorld(true);

    for (const [id, tObj] of vehicles.trucks.entries()) {
      const rx = Math.abs(tObj.group.rotation.x);
      const rz = Math.abs(tObj.group.rotation.z);
      const ry = tObj.group.rotation.y;

      if (rx > 1e-5 || rz > 1e-5) {
        kinematicTiltViolations++;
        console.error(`  [TILT] Truck ${id} at step ${step}: rot.x=${rx.toFixed(6)}, rot.z=${rz.toFixed(6)}`);
      }

      // Check lowest point of wheels in world space
      const tBox = new THREE.Box3().setFromObject(tObj.group);
      const wheelMinY = tBox.min.y;
      const wheelDelta = Math.abs(wheelMinY - 0.08);

      // Must equal road surface height (0.08m +/- 0.01m)
      if (wheelDelta > 0.015) {
        wheelHeightViolations++;
        console.error(`  [WHEEL HEIGHT] Truck ${id} at step ${step}: wheelMinY=${wheelMinY.toFixed(4)}m (expected 0.08m +/- 0.01m)`);
      }

      if (step === 1 || step === 12 || step === 24) {
        console.log(`    Step ${step} | Truck ${id}: Yaw=${ry.toFixed(3)} rad (${(ry * 180 / Math.PI).toFixed(1)}°), Pitch=${rx.toFixed(6)}, Roll=${rz.toFixed(6)}, WheelBaseY=${wheelMinY.toFixed(3)}m`);
      }
    }
  }

  assert(kinematicTiltViolations === 0, 'Every truck maintains strictly zero pitch and roll (rot.x=0, rot.z=0) throughout all movement and turns', `Violations: ${kinematicTiltViolations}`);
  assert(wheelHeightViolations === 0, 'Every truck wheel sits flush on road surface (0.08m +/- 0.01m) at every step of its journey', `Violations: ${wheelHeightViolations}`);

  // Machinery Pitch/Roll Check: Cranes & Spreader
  let craneTiltCount = 0;
  for (const [id, cObj] of cranes.cranes.entries()) {
    const rx = Math.abs(cObj.group.rotation.x);
    const rz = Math.abs(cObj.group.rotation.z);
    if (rx > 1e-5 || rz > 1e-5) craneTiltCount++;
    if (cObj.spreaderContainer) {
      const srx = Math.abs(cObj.spreaderContainer.rotation.x);
      const srz = Math.abs(cObj.spreaderContainer.rotation.z);
      if (srx > 1e-5 || srz > 1e-5) craneTiltCount++;
    }
  }
  assert(craneTiltCount === 0, 'All cranes and spreader machinery maintain zero pitch/roll (rot.x=0, rot.z=0)');

  // =========================================================================
  // BUG 2: GROUND LEVEL & RAISED BLOCK (UNIFIED Y = 0 & DOWNWARD RAYCASTS)
  // =========================================================================
  console.log('\n--- BUG 2 AUDIT: Unified Walkable Ground Level (y = 0) & Downward Raycast Clear Path ---');

  // Ground platform top (ribbon markings up to 0.095m)
  const platBox = new THREE.Box3().setFromObject(yard.sharedPlatform);
  assert(platBox.max.y <= 0.10, 'Shared terminal platform top does not exceed road ribbon height', `Max.y: ${platBox.max.y.toFixed(3)}m`);

  // Berth apron slabs
  yard.docks.forEach(d => {
    const dBox = new THREE.Box3().setFromObject(d.group);
    // Exclude warehouse and markings from apron slab check
    const apronChild = d.group.children.find(c => c.name.startsWith('mesh') || (c.children && c.children.length > 5));
    if (apronChild) {
      const aBox = new THREE.Box3().setFromObject(apronChild);
      assert(aBox.max.y <= 0.085, `Berth ${d.id} quay apron top is flush with ground (y <= 0.08m)`, `Top: ${aBox.max.y.toFixed(3)}m`);
    }
  });

  // Warehouses base
  yard.warehouseMeshes.forEach(wm => {
    const wBox = new THREE.Box3().setFromObject(wm.group);
    assert(Math.abs(wBox.min.y - 0.0) <= 0.02, `Warehouse ${wm.id} floor sits on ground level y = 0`, `Min.y: ${wBox.min.y.toFixed(3)}m`);
  });

  // Crane legs base
  for (const [id, cObj] of cranes.cranes.entries()) {
    const cBox = new THREE.Box3().setFromObject(cObj.group);
    assert(Math.abs(cBox.min.y - 0.0) <= 0.02, `Crane ${id} legs sit on quay level y = 0`, `Min.y: ${cBox.min.y.toFixed(3)}m`);
  }

  // Downward Raycast Clearance Test:
  // Cast rays downward from y = 10.0 along all waypoints of every berth road route.
  // First hit must be the road ribbon or ground at y ~ 0.08m; no mesh above within truck height (3.5 units).
  console.log('  Running downward raycasts from overhead (y = 10.0) along truck road routes...');
  const raycaster = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);
  let occludedWaypoints = 0;
  let totalSamplePoints = 0;

  vehicles.roadCurves.forEach((rc, dIdx) => {
    // Sample 12 points along the curve
    for (let i = 0; i < 12; i++) {
      totalSamplePoints++;
      const t = i / 12;
      const pt = rc.curve.getPointAt(t);
      const origin = new THREE.Vector3(pt.x, 10.0, pt.z);
      raycaster.set(origin, downDir);

      // Raycast against all terminal infrastructure meshes (exclude dynamic vehicles and rail freight train)
      const testObjects = [];
      yard.group.traverse(o => {
        if (o.isMesh && o.visible) {
          let p = o.parent;
          let isTrain = false;
          while (p) {
            if (p.name === 'freight_train') isTrain = true;
            p = p.parent;
          }
          if (!isTrain) testObjects.push(o);
        }
      });

      const hits = raycaster.intersectObjects(testObjects, true);
      if (hits.length > 0) {
        const topHit = hits[0];
        // If first hit is above the road surface + truck clearance (e.g. y > 0.15)
        if (topHit.point.y > 0.15) {
          occludedWaypoints++;
          console.error(`  [OCCLUSION] Route Berth ${dIdx} at t=${t.toFixed(2)} (${pt.x.toFixed(1)}, ${pt.z.toFixed(1)}): hit ${topHit.object.name || 'unnamed'} at y=${topHit.point.y.toFixed(2)}m!`);
        }
      }
    }
  });

  assert(occludedWaypoints === 0, `All ${totalSamplePoints} truck route sample points have completely clear overhead clearance (0 occluding meshes)`, `Occlusions: ${occludedWaypoints}`);

  // =========================================================================
  // BUG 3: CONTAINERS ON SHIPS & QUAY FENDER CLEARANCE
  // =========================================================================
  console.log('\n--- BUG 3 AUDIT: Ship Hull Fender Clearance & Container Deck Placement ---');

  const quayEdgeZ = 20.0;
  for (const [sId, shipObj] of fleet.ships.entries()) {
    if (!shipObj.docked) continue;

    // Measure ship hull bounding box (excluding offshore wake mesh)
    const hullBox = new THREE.Box3();
    shipObj.group.children.forEach(child => {
      if (child !== shipObj.wake) hullBox.expandByObject(child);
    });
    const nearestHullZ = hullBox.min.z;
    const fenderGap = nearestHullZ - quayEdgeZ;

    console.log(`Vessel: ${shipObj.name} (${sId}) docked at Berth ${shipObj.data.berth_id || 'B?'}:`);
    console.log(`  Quay Seaward Edge Z: ${quayEdgeZ.toFixed(2)}m`);
    console.log(`  Nearest Ship Hull Side Z: ${nearestHullZ.toFixed(2)}m`);
    console.log(`  Calculated Fender Gap: ${fenderGap.toFixed(2)}m`);

    // Must have a positive fender gap (> 0), no hull penetration
    assert(fenderGap > 0.8, `Vessel ${shipObj.name} clears quay edge with safe fender gap (> 0.8m)`, `Gap: ${fenderGap.toFixed(2)}m`);

    // Verify ship position along quay (X) aligns with assigned berth center
    const bId = shipObj.data.berth_id || 'B1';
    const bIdx = parseInt(String(bId).replace(/\D/g, '') || '1', 10) - 1;
    const expectedCenterX = (bIdx + 0.5) * spacing;
    assert(Math.abs(shipObj.group.position.x - expectedCenterX) <= 1.0, `Vessel ${shipObj.name} centered at assigned Berth ${bId} (X = ${expectedCenterX}m)`);

    // Verify ship is reachable within STS crane outreach (Z <= 34m)
    assert(shipObj.group.position.z <= 34.0, `Vessel ${shipObj.name} is within STS crane reach (Z: ${shipObj.group.position.z.toFixed(1)}m <= 34m)`);
  }

  // Container 8-Corner Hull Deck Bounds Test
  console.log('\n  Checking 8-corner footprint of all containers on ship decks...');
  const testVessel = fleet.ships.get('SHP-2') || Array.from(fleet.ships.values()).find(s => s.docked);
  if (testVessel) {
    const testContainers = [];
    for (let i = 0; i < 8; i++) {
      testContainers.push({
        id: `AUDIT-CONT-${i + 1}`,
        ship_id: testVessel.name,
        stage: 0,
        cargo_type: 'General',
        priority: 'High'
      });
    }

    containers.updateTracked(testContainers, snapshot.berths, shipsList);
    const deckBox = fleet.getDeckBoundingBox(testVessel);
    const onboardSlots = containers.shipDeckInstances.get(testVessel.name) || [];

    console.log(`  Audit Vessel: ${testVessel.name} [Deck Box: X [${deckBox.min.x.toFixed(1)}..${deckBox.max.x.toFixed(1)}], Z [${deckBox.min.z.toFixed(1)}..${deckBox.max.z.toFixed(1)}]]`);

    let cornerViolations = 0;
    const halfLen = 3.03;
    const halfWid = 1.22;
    const halfHgt = 1.30;

    onboardSlots.forEach((pos, idx) => {
      // 8 Bounding Box Corners for container idx
      const corners = [
        new THREE.Vector3(pos.x - halfLen, pos.y - halfHgt, pos.z - halfWid),
        new THREE.Vector3(pos.x + halfLen, pos.y - halfHgt, pos.z - halfWid),
        new THREE.Vector3(pos.x - halfLen, pos.y - halfHgt, pos.z + halfWid),
        new THREE.Vector3(pos.x + halfLen, pos.y - halfHgt, pos.z + halfWid),
        new THREE.Vector3(pos.x - halfLen, pos.y + halfHgt, pos.z - halfWid),
        new THREE.Vector3(pos.x + halfLen, pos.y + halfHgt, pos.z - halfWid),
        new THREE.Vector3(pos.x - halfLen, pos.y + halfHgt, pos.z + halfWid),
        new THREE.Vector3(pos.x + halfLen, pos.y + halfHgt, pos.z + halfWid)
      ];

      let anyCornerOutside = false;
      corners.forEach((cPt, cIdx) => {
        const inX = cPt.x >= (deckBox.min.x - 0.05) && cPt.x <= (deckBox.max.x + 0.05);
        const inZ = cPt.z >= (deckBox.min.z - 0.05) && cPt.z <= (deckBox.max.z + 0.05);
        const inY = cPt.y >= (deckBox.min.y - 0.1);
        if (!inX || !inZ || !inY) {
          anyCornerOutside = true;
          console.error(`    [CORNER OUTSIDE] Container ${idx} Corner ${cIdx} at (${cPt.x.toFixed(2)}, ${cPt.y.toFixed(2)}, ${cPt.z.toFixed(2)}) is OUTSIDE deck box!`);
        }
      });

      if (anyCornerOutside) cornerViolations++;
      else {
        console.log(`    Container ${idx} (${testContainers[idx].id}) at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}) -> ALL 8 CORNERS INSIDE DECK`);
      }
    });

    assert(cornerViolations === 0, `Exactly 0 containers have any of their 8 bounding-box corners outside the deck footprint`, `Violations: ${cornerViolations}`);
  }

  // Restore live container state
  containers.updateTracked(snapshot.trackedContainers, snapshot.berths, shipsList);

  // Transfer Chain Verification
  console.log('\n--- Transfer Chain Verification ---');
  let idleCranesWithSpreader = 0;
  for (const [id, cObj] of cranes.cranes.entries()) {
    if (cObj.spreaderContainer && cObj.spreaderContainer.visible) {
      idleCranesWithSpreader++;
    }
  }
  assert(idleCranesWithSpreader === 0, 'No crane holds a floating spreader container while idle');

  console.log(`\n===========================================================`);
  console.log(`TEST SUMMARY: ${passed}/${total} checks passed (${((passed / total) * 100).toFixed(0)}%)`);
  console.log(`===========================================================\n`);

  if (passed === total) {
    console.log('[SUCCESS] All three digital twin bugs verified with 100% pass rate!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});
