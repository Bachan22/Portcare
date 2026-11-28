const fs = require('fs');
const vm = require('vm');

const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const gltfCode = fs.readFileSync('portsync-project/frontend/js/vendor/GLTFLoader.js', 'utf8');

const sandbox = {
  window: {},
  document: { createElement: () => ({}) },
  console
};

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

  const ship = await modelLibrary.getShip();
  console.log('Ship loaded and normalized:');
  const bBox = new THREE.Box3().setFromObject(ship);
  console.log('Bounds:', bBox.min, bBox.max);

  // Cast rays down from y = 50.0
  const raycaster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);

  const testMeshes = [];
  ship.traverse(c => {
    if (c.isMesh) testMeshes.push(c);
  });

  console.log('Test meshes in ship:', testMeshes.length);

  // Grid scan
  const validCells = [];
  let minDeckY = Infinity;
  let maxDeckY = -Infinity;

  for (let x = -35; x <= 35; x += 1.0) {
    for (let z = -8; z <= 8; z += 0.5) {
      raycaster.set(new THREE.Vector3(x, 50.0, z), down);
      const hits = raycaster.intersectObjects(testMeshes, true);
      if (hits.length > 0) {
        const top = hits[0];
        const ptY = top.point.y;
        if (x === 0 && (z === 0 || z === 4 || z === -4)) {
          console.log(`Sample at (${x}, ${z}): hit ${top.object.name} at y=${ptY.toFixed(2)}`);
        }
        if (ptY >= 4.0 && ptY <= 15.0) {
          validCells.push({ x, z, y: ptY });
          if (ptY < minDeckY) minDeckY = ptY;
          if (ptY > maxDeckY) maxDeckY = ptY;
        }
      }
    }
  }

  console.log('Valid deck cells found:', validCells.length);
  console.log(`Deck elevation range: min ${minDeckY.toFixed(2)}m, max ${maxDeckY.toFixed(2)}m`);

  // Analyze profile along X: min and max Z for each X slice
  const xProfile = new Map();
  validCells.forEach(c => {
    const k = c.x.toFixed(1);
    if (!xProfile.has(k)) {
      xProfile.set(k, { minZ: c.z, maxZ: c.z, y: c.y });
    } else {
      const p = xProfile.get(k);
      if (c.z < p.minZ) p.minZ = c.z;
      if (c.z > p.maxZ) p.maxZ = c.z;
    }
  });

  console.log('\nDeck width profile along vessel length (X):');
  for (const [x, p] of xProfile.entries()) {
    const xNum = parseFloat(x);
    if (xNum % 4 === 0) {
      const width = p.maxZ - p.minZ;
      console.log(`  X = ${x.padStart(5)}m : Z [${p.minZ.toFixed(2)} .. ${p.maxZ.toFixed(2)}] (width: ${width.toFixed(2)}m) at y=${p.y.toFixed(2)}m`);
    }
  }
});
