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

  // 1. Test Ship with baked containers hidden
  const glbShip = await modelLibrary.getShip();
  glbShip.traverse(child => {
    if (child.isMesh) {
      const matName = child.material ? child.material.name : '';
      if (['mat12', 'mat8', 'mat5', 'mat14', 'mat10', 'mat3'].includes(matName) || (matName === 'mat21' && child.name.includes('1196106066'))) {
        child.visible = false;
      }
    }
  });
  glbShip.updateMatrixWorld(true);

  const testMeshes = [];
  glbShip.traverse(c => { if (c.isMesh && c.visible) testMeshes.push(c); });

  const raycaster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);

  function raycastDeck(x, z) {
    raycaster.set(new THREE.Vector3(x, 40.0, z), down);
    const hits = raycaster.intersectObjects(testMeshes, true);
    if (hits.length === 0) return null;
    const h = hits[0];
    const norm = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0,1,0);
    return { y: h.point.y, normY: norm.y, obj: h.object.name };
  }

  // Measure deck elevation
  let deckY = 11.36;
  const sampleHit = raycastDeck(0, 0);
  if (sampleHit) deckY = sampleHit.y;
  console.log(`Measured Deck Y: ${deckY.toFixed(2)}m`);

  // Candidate bays and rows
  const hX = 3.03;
  const hZ = 1.22;
  const margin = 0.35;

  const bays = [-6.4, 0.0, 6.4, 12.8, 19.2];
  const rows = [-2.6, 0.0, 2.6];

  const validSlots = [];

  for (const bx of bays) {
    for (const rz of rows) {
      const corners = [
        { x: bx - hX, z: rz - hZ },
        { x: bx + hX, z: rz - hZ },
        { x: bx - hX, z: rz + hZ },
        { x: bx + hX, z: rz + hZ }
      ];

      let allFourPass = true;
      let err = '';

      for (let i = 0; i < 4; i++) {
        const c = corners[i];
        const hit = raycastDeck(c.x, c.z);
        if (!hit) {
          allFourPass = false; err = `Corner ${i} misses deck (water)`; break;
        }
        if (hit.normY < 0.8) {
          allFourPass = false; err = `Corner ${i} hits sloped hull side (${hit.normY.toFixed(2)})`; break;
        }
        if (hit.y > deckY + 1.2) {
          allFourPass = false; err = `Corner ${i} hits superstructure/bridge at y=${hit.y.toFixed(2)}`; break;
        }
        if (Math.abs(hit.y - deckY) > 1.0) {
          allFourPass = false; err = `Corner ${i} height delta (${hit.y.toFixed(2)} vs ${deckY.toFixed(2)})`; break;
        }
      }

      if (allFourPass) {
        validSlots.push({ x: bx, z: rz, y: deckY + 1.30 });
        console.log(`[VALID] Bay X=${bx.toFixed(1)}m, Row Z=${rz.toFixed(1)}m: ALL 4 CORNERS HIT DECK SURFACE`);
      } else {
        console.log(`[EXCLUDED] Bay X=${bx.toFixed(1)}m, Row Z=${rz.toFixed(1)}m: ${err}`);
      }
    }
  }

  console.log(`\nValid Tier-0 Slots: ${validSlots.length}`);
  console.log(`With 2 Tiers: ${validSlots.length * 2} slots available`);
});
