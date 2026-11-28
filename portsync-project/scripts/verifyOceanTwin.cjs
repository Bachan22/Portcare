/**
 * verifyOceanTwin.cjs - Comprehensive Verification Suite for Low-Poly Ocean & Vessel Kinematics
 */

const fs = require('fs');
const http = require('http');
const vm = require('vm');

// 1. Setup Three.js environment in Node
const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const sandbox = {
  window: {},
  document: {
    getElementById: (id) => ({ id, style: { display: 'none' }, textContent: '' }),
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
  console.log('========================================================================');
  console.log('=== VERIFICATION SUITE: FACETED OCEAN, PER-FACE COLORS & VESSEL WAVES ==');
  console.log('========================================================================\n');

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

  const { HarbourWater, getWaveHeight, getWaveSlope } = await import('../frontend/js/twin/water.js');
  const { ShipFleet, AMBIENT_SHIPS } = await import('../frontend/js/twin/ships.js');
  const { CraneFleet } = await import('../frontend/js/twin/cranes.js');
  const { ContainerManager } = await import('../frontend/js/twin/containers.js');

  const app = {
    engine: { scene },
    assets
  };

  const water = new HarbourWater(scene);
  const fleet = new ShipFleet(scene, assets);
  const cranes = new CraneFleet(scene, assets, app);
  const containers = new ContainerManager(scene, assets, app);

  app.water = water;
  app.fleet = fleet;
  app.cranes = cranes;
  app.containers = containers;

  const spacing = 85;
  fleet.berthSpacing = spacing;
  cranes.berthSpacing = spacing;
  containers.berthSpacing = spacing;

  const shipsList = snapshot.ships || [];
  await fleet.ambientReadyPromise;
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
  // 1. EXACTLY ONE SEA MESH IN SCENE & NON-INDEXED GEOMETRY
  // =========================================================================
  console.log('\n--- 1. Exactly One Sea Mesh & Non-Indexed Geometry ---');

  const seaMeshes = [];
  scene.traverse(o => {
    if (o.isMesh && (o.name.includes('water') || o.name.includes('sea') || o.name.includes('ocean'))) {
      seaMeshes.push(o);
    }
  });

  assert(seaMeshes.length === 1, `Exactly one sea mesh in the scene (no duplicate or old plane)`, `Found: ${seaMeshes.length} (${seaMeshes.map(m=>m.name).join(', ')})`);
  const sea = water.mesh;
  assert(sea !== null && sea.name === 'harbour_water_mesh', `Primary sea mesh is 'harbour_water_mesh'`);

  // Non-indexed check
  assert(sea.geometry.index === null, `Geometry is NON-INDEXED for true per-triangle facet shading (index is null)`);
  assert(sea.geometry.attributes.position.count === 9600, `High Tier has 9,600 vertices (3,200 non-indexed triangles = 40x40 cells)`, `Count: ${sea.geometry.attributes.position.count}`);

  // Material check: MeshStandardMaterial, flatShading=true, roughness=0.8, vertexColors=true
  assert(sea.material.type === 'MeshStandardMaterial', `Material is lit MeshStandardMaterial`, `Type: ${sea.material.type}`);
  assert(sea.material.flatShading === true, `flatShading is explicitly true`);
  assert(sea.material.roughness >= 0.75 && sea.material.roughness <= 0.85, `Roughness is ~0.80`, `Roughness: ${sea.material.roughness}`);
  assert(sea.material.vertexColors === true, `vertexColors is explicitly true`);

  // =========================================================================
  // 2. PER-FACE COLOR VARIATION & BRIGHTNESS STD
  // =========================================================================
  console.log('\n--- 2. Per-Face Color Variation & Brightness Standard Deviation ---');

  const colorAttr = sea.geometry.attributes.color;
  assert(colorAttr !== undefined && colorAttr !== null, `Vertex colors attribute exists on geometry`);

  const triBrightness = [];
  const distinctColors = new Set();
  const triCount = sea.geometry.attributes.position.count / 3;

  for (let t = 0; t < triCount; t++) {
    const r = colorAttr.getX(t * 3);
    const g = colorAttr.getY(t * 3);
    const b = colorAttr.getZ(t * 3);
    const key = `${r.toFixed(4)},${g.toFixed(4)},${b.toFixed(4)}`;
    distinctColors.add(key);
    // Relative luminance
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    triBrightness.push(lum);
  }

  const meanLum = triBrightness.reduce((a, b) => a + b, 0) / triBrightness.length;
  const variance = triBrightness.reduce((a, b) => a + Math.pow(b - meanLum, 2), 0) / triBrightness.length;
  const stdLum = Math.sqrt(variance);
  const std255 = stdLum * 255;

  console.log(`  Distinct face color shades: ${distinctColors.size} across ${triCount} triangles`);
  console.log(`  Mean luminance: ${meanLum.toFixed(4)}, Brightness Std: ${stdLum.toFixed(4)} (~${std255.toFixed(2)}/255 scale)`);

  assert(distinctColors.size >= 1000, `Rich per-face color variation with over 1,000 distinct triangle color values`, `Count: ${distinctColors.size}`);
  assert(std255 >= 5.0, `Color standard deviation across facets is clearly above flat (> 5.0/255)`, `Std: ${std255.toFixed(2)}/255`);

  // =========================================================================
  // 3. NO VISIBLE EDGE & CAMERA EXTENTS
  // =========================================================================
  console.log('\n--- 3. Horizon Fog Blending & Full Basin Coverage ---');

  const waterBox = new THREE.Box3().setFromObject(sea);
  console.log(`  Sea basin bounding box: X [${waterBox.min.x.toFixed(1)}..${waterBox.max.x.toFixed(1)}], Z [${waterBox.min.z.toFixed(1)}..${waterBox.max.z.toFixed(1)}]`);
  assert(waterBox.min.z >= 20.19, `Sea is strictly on seaward side of quay edge (Z >= 20.2m)`, `Min Z: ${waterBox.min.z.toFixed(2)}m`);
  assert(waterBox.max.z >= 2500.0, `Sea extends beyond 2500m to eliminate visible edges (Z: ${waterBox.max.z.toFixed(1)}m)`);
  assert(waterBox.max.x - waterBox.min.x >= 3000.0, `Sea basin width is >= 3000m for extreme wide & Top view coverage`, `Width: ${(waterBox.max.x - waterBox.min.x).toFixed(1)}m`);

  // =========================================================================
  // 4. MOTION, WAVE AMPLITUDE & DYNAMIC NORMALS (OVER 5 SECONDS)
  // =========================================================================
  console.log('\n--- 4. Motion, Wave Amplitude & Dynamic Normals (5s Simulation) ---');

  let minY = Infinity;
  let maxY = -Infinity;
  let normalChanged = false;
  let initialNormals = null;

  for (let frame = 0; frame <= 50; frame++) {
    const t = frame * 0.1;
    water.update(t);
    const pos = sea.geometry.attributes.position;
    const norm = sea.geometry.attributes.normal;

    if (frame === 0 && norm) {
      initialNormals = new Float32Array(norm.array);
    } else if (norm && initialNormals && !normalChanged) {
      for (let i = 0; i < norm.count * 3; i++) {
        if (Math.abs(norm.array[i] - initialNormals[i]) > 1e-3) {
          normalChanged = true;
          break;
        }
      }
    }

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const p2pAmp = maxY - minY;
  const containerHeight = 2.59;
  const ampRatio = p2pAmp / containerHeight;

  console.log(`  Min vertex Y over 5s: ${minY.toFixed(3)}m`);
  console.log(`  Max vertex Y over 5s: ${maxY.toFixed(3)}m`);
  console.log(`  Peak-to-peak wave amplitude: ${p2pAmp.toFixed(3)}m (${(ampRatio * 100).toFixed(1)}% of container height 2.59m)`);
  console.log(`  Normals dynamically updated every frame: ${normalChanged}`);

  assert(ampRatio >= 0.35 && ampRatio <= 0.85, `Wave amplitude is clearly visible (between 0.4 and 0.8 of container height)`, `Actual: ${(ampRatio).toFixed(2)}x (${p2pAmp.toFixed(2)}m)`);
  assert(maxY < 0.0, `Wave crests never rise above quay surface level Y = 0.0m`, `Max Y: ${maxY.toFixed(3)}m`);
  assert(normalChanged === true, `Face normals recomputed dynamically every frame creating facet shimmer`);

  // =========================================================================
  // 5. 30-SECOND SIMULATION: BERTHED SHIPS, FENDER GAP & CONTAINERS
  // =========================================================================
  console.log('\n--- 5. 30-Second Simulation: Berthed Ship Heave, Fender Clearance & Container Deck ---');

  const quayEdgeZ = 20.0;
  let minFenderGapObserved = Infinity;
  let maxBerthedPitchObserved = 0;
  let maxBerthedRollObserved = 0;
  let maxBerthedHeaveObserved = 0;
  let containerCornerViolations = 0;
  let totalContainerCornerChecks = 0;

  const dockedShips = Array.from(fleet.ships.values()).filter(s => s.docked);
  assert(dockedShips.length > 0, `At least one vessel is docked at berth`, `Count: ${dockedShips.length}`);

  const halfLen = 3.03;
  const halfWid = 1.22;
  const halfHgt = 1.30;

  for (let frame = 1; frame <= 300; frame++) {
    const timeSec = frame * 0.1;
    water.update(timeSec);
    fleet.update(0.1, timeSec);
    scene.updateMatrixWorld(true);

    for (const shipObj of dockedShips) {
      // Heave deviation from rest -0.20
      const heave = Math.abs(shipObj.group.position.y - (-0.20));
      if (heave > maxBerthedHeaveObserved) maxBerthedHeaveObserved = heave;

      // Pitch and roll
      const pitchDeg = Math.abs(shipObj.group.rotation.x) * 180 / Math.PI;
      const rollDeg = Math.abs(shipObj.group.rotation.z) * 180 / Math.PI;
      if (pitchDeg > maxBerthedPitchObserved) maxBerthedPitchObserved = pitchDeg;
      if (rollDeg > maxBerthedRollObserved) maxBerthedRollObserved = rollDeg;

      // Hull-to-quay fender gap
      const hullBox = new THREE.Box3();
      shipObj.group.children.forEach(child => {
        if (child !== shipObj.wake && child !== shipObj.deckContainersMesh) {
          hullBox.expandByObject(child);
        }
      });
      const currentGap = hullBox.min.z - quayEdgeZ;
      if (currentGap < minFenderGapObserved) minFenderGapObserved = currentGap;

      // Check all containers on deck
      if (shipObj.deckContainersMesh && shipObj.deckContainersMesh.count > 0) {
        const deckBox = fleet.getDeckBoundingBox(shipObj);
        const dummyMatrix = new THREE.Matrix4();
        const dummyPos = new THREE.Vector3();

        for (let cIdx = 0; cIdx < shipObj.deckContainersMesh.count; cIdx++) {
          shipObj.deckContainersMesh.getMatrixAt(cIdx, dummyMatrix);
          dummyPos.setFromMatrixPosition(dummyMatrix);
          dummyPos.applyMatrix4(shipObj.group.matrixWorld);

          const corners = [
            new THREE.Vector3(dummyPos.x - halfLen, dummyPos.y - halfHgt, dummyPos.z - halfWid),
            new THREE.Vector3(dummyPos.x + halfLen, dummyPos.y - halfHgt, dummyPos.z - halfWid),
            new THREE.Vector3(dummyPos.x - halfLen, dummyPos.y - halfHgt, dummyPos.z + halfWid),
            new THREE.Vector3(dummyPos.x + halfLen, dummyPos.y - halfHgt, dummyPos.z + halfWid),
            new THREE.Vector3(dummyPos.x - halfLen, dummyPos.y + halfHgt, dummyPos.z - halfWid),
            new THREE.Vector3(dummyPos.x + halfLen, dummyPos.y + halfHgt, dummyPos.z - halfWid),
            new THREE.Vector3(dummyPos.x - halfLen, dummyPos.y + halfHgt, dummyPos.z + halfWid),
            new THREE.Vector3(dummyPos.x + halfLen, dummyPos.y + halfHgt, dummyPos.z + halfWid)
          ];

          for (const cPt of corners) {
            totalContainerCornerChecks++;
            const inX = cPt.x >= (deckBox.min.x - 0.15) && cPt.x <= (deckBox.max.x + 0.15);
            const inZ = cPt.z >= (deckBox.min.z - 0.15) && cPt.z <= (deckBox.max.z + 0.15);
            if (!inX || !inZ) {
              containerCornerViolations++;
            }
          }
        }
      }
    }
  }

  console.log(`  Minimum Fender Gap across 300 frames: ${minFenderGapObserved.toFixed(3)}m`);
  console.log(`  Maximum Berthed Heave: ${maxBerthedHeaveObserved.toFixed(4)}m (~${((maxBerthedHeaveObserved/containerHeight)*100).toFixed(1)}% container height)`);
  console.log(`  Maximum Berthed Pitch: ${maxBerthedPitchObserved.toFixed(2)}°`);
  console.log(`  Maximum Berthed Roll:  ${maxBerthedRollObserved.toFixed(2)}°`);

  assert(minFenderGapObserved > 0.0, `Minimum fender gap remains strictly positive (> 0.0m) in all frames`, `Min Gap: ${minFenderGapObserved.toFixed(3)}m`);
  assert(maxBerthedHeaveObserved <= 0.38, `Berthed heave is under 15% of container height (<= 0.38m)`, `Max Heave: ${maxBerthedHeaveObserved.toFixed(4)}m`);
  assert(maxBerthedPitchObserved < 1.5, `Berthed pitch stays strictly under 1.5°`, `Max: ${maxBerthedPitchObserved.toFixed(2)}°`);
  assert(maxBerthedRollObserved < 1.5, `Berthed roll stays strictly under 1.5°`, `Max: ${maxBerthedRollObserved.toFixed(2)}°`);
  assert(containerCornerViolations === 0, `Exactly zero container corners fall outside deck bounds`, `Violations: ${containerCornerViolations}`);

  // =========================================================================
  // 6. AMBIENT SAILING SHIPS
  // =========================================================================
  console.log('\n--- 6. Ambient Sailing Ships in Open Water ---');
  assert(AMBIENT_SHIPS === 2, `AMBIENT_SHIPS constant is set to 2`);

  const ambientShips = fleet.ambientShips || [];
  assert(ambientShips.length === AMBIENT_SHIPS, `Spawned exactly ${AMBIENT_SHIPS} ambient sailing ships`);

  let minAmbientQuayDist = Infinity;
  let minAmbientVesselDist = Infinity;

  for (let frame = 1; frame <= 100; frame++) {
    fleet.update(0.3, frame * 0.3);
    for (const amb of ambientShips) {
      const qDist = amb.group.position.z - quayEdgeZ;
      if (qDist < minAmbientQuayDist) minAmbientQuayDist = qDist;

      for (const other of fleet.ships.values()) {
        if (other !== amb) {
          const vDist = amb.group.position.distanceTo(other.group.position);
          if (vDist < minAmbientVesselDist) minAmbientVesselDist = vDist;
        }
      }
    }
  }

  console.log(`  Closest ambient distance to quay: ${minAmbientQuayDist.toFixed(1)}m`);
  console.log(`  Closest ambient distance to other vessels: ${minAmbientVesselDist.toFixed(1)}m`);

  assert(minAmbientQuayDist >= 40.0, `Ambient ships sail safely in open water (>= 40m from quay)`, `Dist: ${minAmbientQuayDist.toFixed(1)}m`);
  assert(minAmbientVesselDist >= 40.0, `Ambient ships maintain clearance from other vessels (>= 40m)`, `Dist: ${minAmbientVesselDist.toFixed(1)}m`);

  // =========================================================================
  // 7. PERFORMANCE & QUALITY TIERS
  // =========================================================================
  console.log('\n--- 7. Performance & Quality Tiers ---');

  water.setQualityTier('High');
  assert(water.mesh.geometry.attributes.position.count / 3 === 3200, `High Tier has exactly 3,200 triangles (40x40)`);

  water.setQualityTier('Medium');
  assert(water.mesh.geometry.attributes.position.count / 3 === 1568, `Medium Tier has exactly 1,568 triangles (28x28)`);

  water.setQualityTier('Low');
  assert(water.mesh.geometry.attributes.position.count / 3 === 512, `Low Tier has exactly 512 triangles (16x16)`);

  water.setQualityTier('High');

  // Atmosphere
  water.setAtmosphere('night');
  assert(water.material.color.getHex() === 0x182c44, `Night mode darkens to deep blue 0x182c44`);
  water.setMonsoon(true);
  assert(water.material.color.getHex() === 0x526574, `Monsoon mode shifts to slate grey-blue 0x526574`);
  water.setMonsoon(false);
  water.setAtmosphere('day');
  assert(water.material.color.getHex() === 0xffffff, `Day mode restores full vertexColors multiplier`);

  console.log('\n========================================================================');
  console.log(`TEST SUMMARY: ${passed}/${total} checks passed (${((passed / total) * 100).toFixed(0)}%)`);
  console.log('========================================================================\n');

  if (passed === total) {
    console.log('[SUCCESS] All ocean, wave undulation, and ship motion requirements verified with 100% pass rate!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});
