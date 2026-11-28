const fs = require('fs');
const http = require('http');
const vm = require('vm');

// 1. Setup Three.js environment in Node
const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const sandbox = {
  window: {},
  document: {
    getElementById: () => ({ style: {}, textContent: '' }),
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

async function diagnose() {
  console.log('====================================================');
  console.log('=== DIAGNOSING BLACK WALL-LIKE SLABS / OBJECTS =====');
  console.log('====================================================\n');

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
  const { ContainerManager } = await import('../frontend/js/twin/containers.js');

  const app = { engine: { scene }, assets };
  const yard = new PortYard(scene, assets);
  await yard.buildDocksFromBerths(snapshot.berths);

  const containers = new ContainerManager(scene, assets, app);
  await containers.readyPromise;
  containers.updateTracked(snapshot.trackedContainers, snapshot.berths, snapshot.ships);

  console.log('--- 1. Checking meshFiller ---');
  if (containers.meshFiller) {
    console.log('meshFiller count:', containers.meshFiller.count);
    console.log('meshFiller instanceColor exists:', !!containers.meshFiller.instanceColor);
    if (containers.meshFiller.instanceColor) {
      console.log('meshFiller instanceColor array length:', containers.meshFiller.instanceColor.array.length);
      console.log('Expected length (count * 3):', containers.meshFiller.count * 3);
      if (containers.meshFiller.instanceColor.array.length < containers.meshFiller.count * 3) {
        console.log('CRITICAL DEFECT: instanceColor array is TRUNCATED / ZERO LENGTH!');
      }
    }
  }

  console.log('\n--- 2. Checking meshTracked ---');
  if (containers.meshTracked) {
    console.log('meshTracked count:', containers.meshTracked.count);
    console.log('meshTracked instanceColor exists:', !!containers.meshTracked.instanceColor);
    if (containers.meshTracked.instanceColor) {
      console.log('meshTracked instanceColor array length:', containers.meshTracked.instanceColor.array.length);
    }
  }

  console.log('\n--- 3. Traversing scene for ALL black or near-black meshes or objects ---');
  const blackObjects = [];
  scene.traverse(o => {
    if (o.isMesh) {
      const mat = o.material;
      if (mat) {
        let isDark = false;
        if (mat.color) {
          const hex = mat.color.getHex();
          const r = mat.color.r;
          const g = mat.color.g;
          const b = mat.color.b;
          // check if near black (< 0.08)
          if (r < 0.08 && g < 0.08 && b < 0.08) {
            isDark = true;
          }
        }
        if (isDark || (o.isInstancedMesh && (!o.instanceColor || o.instanceColor.array.length === 0))) {
          const bBox = new THREE.Box3().setFromObject(o);
          const sz = new THREE.Vector3();
          bBox.getSize(sz);
          blackObjects.push({
            name: o.name || 'unnamed',
            type: o.type,
            parentName: o.parent ? o.parent.name : 'root',
            matName: mat.name,
            matType: mat.type,
            colorHex: mat.color ? '#' + mat.color.getHexString() : 'none',
            hasInstanceColor: o.isInstancedMesh ? (!!o.instanceColor && o.instanceColor.array.length > 0) : 'n/a',
            position: { x: o.position.x.toFixed(2), y: o.position.y.toFixed(2), z: o.position.z.toFixed(2) },
            worldSize: { x: sz.x.toFixed(2), y: sz.y.toFixed(2), z: sz.z.toFixed(2) },
            worldCenter: { x: ((bBox.min.x + bBox.max.x)/2).toFixed(2), y: ((bBox.min.y + bBox.max.y)/2).toFixed(2), z: ((bBox.min.z + bBox.max.z)/2).toFixed(2) }
          });
        }
      }
    }
  });

  console.log(JSON.stringify(blackObjects, null, 2));
}

diagnose().catch(console.error);
