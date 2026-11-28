const fs = require('fs');
const path = require('path');
const vm = require('vm');

const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const gltfCode = fs.readFileSync('portsync-project/frontend/js/vendor/GLTFLoader.js', 'utf8');

const sandbox = {
  window: {},
  document: {
    createElement: (tag) => {
      if (tag === 'img') return {};
      if (tag === 'canvas') return { getContext: () => ({}) };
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

vm.runInContext(gltfCode, sandbox);
const GLTFLoader = sandbox.THREE.GLTFLoader || sandbox.window.THREE.GLTFLoader;

const loader = new GLTFLoader();
const glbBuf = fs.readFileSync('portsync-project/frontend/models/Ships/storage_ship_separated.glb');

loader.parse(glbBuf.buffer.slice(glbBuf.byteOffset, glbBuf.byteOffset + glbBuf.byteLength), '', (gltf) => {
  console.log('GLTF loaded successfully!');
  const scene = gltf.scene;

  console.log('\nTop-level nodes in storage_ship_separated.glb:');
  scene.children.forEach(c => console.log(' - Node:', c.name, 'type:', c.type));

  const quay = scene.getObjectByName('Quay');
  if (quay) {
    console.log('\nQuay child meshes:');
    quay.traverse(child => {
      if (child.isMesh) {
        const mat = child.material;
        const col = mat && mat.color ? '#' + mat.color.getHexString() : 'none';
        const b = new THREE.Box3().setFromObject(child);
        const sz = new THREE.Vector3();
        b.getSize(sz);
        console.log(` - ${child.name} (mat: ${mat ? mat.name : 'no mat'}, col: ${col}, size: [${sz.x.toFixed(2)}, ${sz.y.toFixed(2)}, ${sz.z.toFixed(2)}], center: [${((b.min.x+b.max.x)/2).toFixed(2)}, ${((b.min.y+b.max.y)/2).toFixed(2)}, ${((b.min.z+b.max.z)/2).toFixed(2)}])`);
      }
    });
  }

  const wh = scene.getObjectByName('Warehouse');
  if (wh) {
    console.log('\nWarehouse child meshes:');
    wh.traverse(child => {
      if (child.isMesh) {
        const mat = child.material;
        const col = mat && mat.color ? '#' + mat.color.getHexString() : 'none';
        const b = new THREE.Box3().setFromObject(child);
        const sz = new THREE.Vector3();
        b.getSize(sz);
        console.log(` - ${child.name} (mat: ${mat ? mat.name : 'no mat'}, col: ${col}, size: [${sz.x.toFixed(2)}, ${sz.y.toFixed(2)}, ${sz.z.toFixed(2)}], center: [${((b.min.x+b.max.x)/2).toFixed(2)}, ${((b.min.y+b.max.y)/2).toFixed(2)}, ${((b.min.z+b.max.z)/2).toFixed(2)}])`);
      }
    });
  }
}, (err) => console.error('Parse error:', err));
