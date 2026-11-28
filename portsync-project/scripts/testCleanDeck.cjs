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
  // Hide baked containers on ship
  glbShip.traverse(child => {
    if (child.isMesh) {
      const matName = child.material ? child.material.name : '';
      if (['mat12', 'mat8', 'mat5', 'mat14', 'mat10', 'mat3'].includes(matName)) {
        child.visible = false;
      }
    }
  });

  glbShip.updateMatrixWorld(true);

  const testMeshes = [];
  glbShip.traverse(c => { if (c.isMesh && c.visible) testMeshes.push(c); });

  console.log('Visible meshes in ship after removing baked containers:', testMeshes.length);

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

  // Cast along X from -15 to +25
  for (let x = -15; x <= 25; x += 5) {
    const hitsRow = [];
    for (let z = -5; z <= 5; z += 2.5) {
      const hit = raycastDeck(x, z);
      hitsRow.push(hit ? `z=${z}: y=${hit.y.toFixed(2)} (${hit.obj})` : `z=${z}: MISS`);
    }
    console.log(`X = ${x.toFixed(1)}m:`, hitsRow.join(' | '));
  }
});
