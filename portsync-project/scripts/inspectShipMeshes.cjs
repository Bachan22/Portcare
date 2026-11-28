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
  const group = new THREE.Group();
  group.add(glbShip);

  console.log('Meshes in normalized ship:');
  glbShip.traverse(c => {
    if (c.isMesh) {
      const b = new THREE.Box3().setFromObject(c);
      const sz = new THREE.Vector3();
      b.getSize(sz);
      const center = new THREE.Vector3();
      b.getCenter(center);
      console.log(` - ${c.name.padEnd(20)}: center=[${center.x.toFixed(2)}, ${center.y.toFixed(2)}, ${center.z.toFixed(2)}], size=[${sz.x.toFixed(2)}, ${sz.y.toFixed(2)}, ${sz.z.toFixed(2)}]`);
    }
  });

  const totalBox = new THREE.Box3().setFromObject(glbShip);
  console.log('\nTotal Bounding Box: min=[', totalBox.min.x.toFixed(2), totalBox.min.y.toFixed(2), totalBox.min.z.toFixed(2), '] max=[', totalBox.max.x.toFixed(2), totalBox.max.y.toFixed(2), totalBox.max.z.toFixed(2), ']');
});
