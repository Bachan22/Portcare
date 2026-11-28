const fs = require('fs');
const vm = require('vm');
const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const gltfCode = fs.readFileSync('portsync-project/frontend/js/vendor/GLTFLoader.js', 'utf8');
const sandbox = { window: {}, document: { createElement: () => ({}) }, console };
vm.createContext(sandbox);
vm.runInContext(threeCode, sandbox);
const THREE = sandbox.THREE;
sandbox.THREE = THREE; global.THREE = THREE;
vm.runInContext(gltfCode, sandbox);
const GLTFLoader = sandbox.THREE.GLTFLoader;

const loader = new GLTFLoader();
const glbBuf = fs.readFileSync('portsync-project/frontend/models/Ships/storage_ship_separated.glb');

loader.parse(glbBuf.buffer.slice(glbBuf.byteOffset, glbBuf.byteOffset + glbBuf.byteLength), '', async (gltf) => {
  const { modelLibrary } = await import('../frontend/js/twin/modelLibrary.js');
  modelLibrary.THREE = THREE;
  modelLibrary.cache.set(modelLibrary.paths.storageShipSeparated, Promise.resolve(gltf));

  const glbShip = await modelLibrary.getShip();
  glbShip.updateMatrixWorld(true);

  const testMeshes = [];
  glbShip.traverse(c => { if (c.isMesh) testMeshes.push(c); });

  const raycaster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);

  // Helper function to test if a local (x, z) hits deck
  function raycastDeck(x, z) {
    raycaster.set(new THREE.Vector3(x, 40.0, z), down);
    const hits = raycaster.intersectObjects(testMeshes, true);
    if (hits.length === 0) return null;
    const h = hits[0];
    const norm = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0,1,0);
    return { y: h.point.y, normY: norm.y, obj: h.object.name };
  }

  // 1. Scan deck sample points to find true deck elevation
  const deckElevations = [];
  for (let x = -6; x <= 18; x += 2) {
    for (let z = -2; z <= 2; z += 1) {
      const hit = raycastDeck(x, z);
      if (hit && hit.normY > 0.8 && hit.y < 13.0) {
        deckElevations.push(hit.y);
      }
    }
  }
  const deckY = deckElevations.reduce((a,b)=>a+b, 0) / deckElevations.length;
  console.log(`Measured Deck Surface Elevation: ${deckY.toFixed(2)}m`);

  // 2. Container half dimensions
  const hX = 3.03;
  const hZ = 1.22;
  const hY = 1.295;
  const margin = 0.35; // margin from hull edge / superstructure

  // 3. Generate candidate grid of bays and rows
  // Bay centers along X (6.4m pitch), Rows along Z (2.6m pitch)
  const candidateBays = [-8.0, -1.6, 4.8, 11.2, 17.6];
  const candidateRows = [-2.6, 0.0, 2.6];

  const validSlots = [];

  for (const bayX of candidateBays) {
    for (const rowZ of candidateRows) {
      // Test all 4 bottom corners
      const corners = [
        { x: bayX - hX - margin, z: rowZ - hZ - margin },
        { x: bayX + hX + margin, z: rowZ - hZ - margin },
        { x: bayX - hX - margin, z: rowZ + hZ + margin },
        { x: bayX + hX + margin, z: rowZ + hZ + margin }
      ];

      let allFourInside = true;
      let reason = '';

      for (let ci = 0; ci < corners.length; ci++) {
        const c = corners[ci];
        const hit = raycastDeck(c.x, c.z);
        if (!hit) {
          allFourInside = false;
          reason = `Corner ${ci} at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) hits water (no mesh hit)`;
          break;
        }
        if (hit.normY < 0.75) {
          allFourInside = false;
          reason = `Corner ${ci} at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) hits sloped hull side (normY = ${hit.normY.toFixed(2)})`;
          break;
        }
        if (hit.y > deckY + 1.5) {
          allFourInside = false;
          reason = `Corner ${ci} at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) hits superstructure/equipment (${hit.obj} at y=${hit.y.toFixed(1)})`;
          break;
        }
        if (Math.abs(hit.y - deckY) > 1.2) {
          allFourInside = false;
          reason = `Corner ${ci} at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) vertical discrepancy (${hit.y.toFixed(1)} vs deck ${deckY.toFixed(1)})`;
          break;
        }
      }

      if (allFourInside) {
        validSlots.push({ x: bayX, z: rowZ });
        console.log(`[VALID SLOT] Bay X=${bayX.toFixed(1)}m, Row Z=${rowZ.toFixed(1)}m -> ALL 4 CORNERS FULLY ON DECK`);
      } else {
        console.log(`[DISCARDED] Bay X=${bayX.toFixed(1)}m, Row Z=${rowZ.toFixed(1)}m -> ${reason}`);
      }
    }
  }

  console.log(`\nTotal Valid Slot Footprints per tier: ${validSlots.length}`);
  console.log(`Total Capacity with 2 tiers: ${validSlots.length * 2} containers`);
  console.log(`Total Capacity with 3 tiers: ${validSlots.length * 3} containers`);
});
