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

  // Cast ray at midships: x = 0, z = 0
  for (let x = -20; x <= 20; x += 5) {
    for (let z = -4; z <= 4; z += 2) {
      raycaster.set(new THREE.Vector3(x, 100.0, z), down);
      const hits = raycaster.intersectObjects(testMeshes, true);
      if (hits.length > 0) {
        const h = hits[0];
        const norm = h.face ? h.face.normal : new THREE.Vector3();
        // Transform normal to world space
        const worldNorm = norm.clone().transformDirection(h.object.matrixWorld);
        console.log(`Hit at (${x}, ${z}): y=${h.point.y.toFixed(2)}, obj=${h.object.name}, norm=[${worldNorm.x.toFixed(2)}, ${worldNorm.y.toFixed(2)}, ${worldNorm.z.toFixed(2)}]`);
      } else {
        console.log(`Miss at (${x}, ${z})`);
      }
    }
  }
});
