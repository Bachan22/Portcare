const fs = require('fs');
const http = require('http');
const vm = require('vm');

const threeCode = fs.readFileSync('portsync-project/frontend/js/vendor/three.min.js', 'utf8');
const sandbox = {
  window: {},
  document: {
    getElementById: () => ({ style: {} }),
    createElement: () => ({ getContext: () => ({}) })
  },
  console
};

vm.createContext(sandbox);
vm.runInContext(threeCode, sandbox);
const THREE = sandbox.THREE;
global.THREE = THREE;
globalThis.THREE = THREE;

async function measure() {
  const { HarbourWater } = await import('../frontend/js/twin/water.js');
  const scene = new THREE.Scene();
  const water = new HarbourWater(scene);

  const tiers = ['High', 'Medium', 'Low'];
  console.log('Tier Metrics:');
  for (const tier of tiers) {
    water.setQualityTier(tier);
    const tris = water.mesh.geometry.attributes.position.count / 3;
    const verts = water.mesh.geometry.attributes.position.count;
    console.log(`- ${tier}: Triangles = ${tris}, Vertices = ${verts}, Mesh Draw Calls = 1`);
  }
}

measure().catch(console.error);
