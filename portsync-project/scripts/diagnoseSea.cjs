const fs = require('fs');
const http = require('http');
const vm = require('vm');

// Setup Three.js environment in Node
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

async function diagnose() {
  console.log('==============================================');
  console.log('=== STEP 1: SEA & SHIP MOTION DIAGNOSIS ======');
  console.log('==============================================\n');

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
  const { HarbourWater, getWaveHeight, getWaveSlope } = await import('../frontend/js/twin/water.js');
  const { ShipFleet } = await import('../frontend/js/twin/ships.js');

  const yard = new PortYard(scene, assets);
  await yard.buildDocksFromBerths(snapshot.berths);

  const water = new HarbourWater(scene);
  // Wait if async init
  await new Promise(r => setTimeout(r, 100));

  const fleet = new ShipFleet(scene, assets);
  await fleet.ambientReadyPromise;
  await fleet.updateFleet(snapshot.ships || [], snapshot.berths);

  // 1. Check all meshes in the scene related to sea / water / ocean / plane
  console.log('1. All Meshes in Scene related to water / sea / ocean / plane:');
  const allMeshes = [];
  scene.traverse(o => {
    if (o.isMesh) {
      allMeshes.push({
        name: o.name || 'unnamed',
        parentName: o.parent ? o.parent.name : 'root',
        type: o.type,
        matType: o.material ? o.material.type : 'none',
        matColor: o.material && o.material.color ? '#' + o.material.color.getHexString() : 'none',
        matFlatShading: o.material ? !!o.material.flatShading : false,
        matVertexColors: o.material ? !!o.material.vertexColors : false,
        geomType: o.geometry ? o.geometry.type : 'none',
        isIndexed: o.geometry ? !!o.geometry.index : false,
        vertCount: o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count : 0,
        triCount: o.geometry ? (o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0)) : 0,
        bounds: o.geometry ? (() => {
          o.geometry.computeBoundingBox();
          const b = o.geometry.boundingBox;
          return `X:[${b.min.x.toFixed(1)}..${b.max.x.toFixed(1)}], Y:[${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)}], Z:[${b.min.z.toFixed(1)}..${b.max.z.toFixed(1)}]`;
        })() : 'none'
      });
    }
  });

  const waterMeshes = allMeshes.filter(m => 
    m.name.includes('water') || m.name.includes('sea') || m.name.includes('ocean') || 
    m.parentName.includes('water') || m.parentName.includes('sea') || m.parentName.includes('ocean') ||
    m.name.includes('foam')
  );

  console.log(JSON.stringify(waterMeshes, null, 2));

  // Check if old sea plane is in scene underneath
  console.log('\n2. Checking for any other sea meshes underneath or anywhere:');
  const otherPlanes = allMeshes.filter(m => m.geomType.includes('Plane') && !waterMeshes.includes(m));
  console.log('Other plane meshes found:', otherPlanes.length);
  otherPlanes.forEach(p => console.log(`  - ${p.name} (parent: ${p.parentName}, mat: ${p.matType}, color: ${p.matColor})`));

  // 3. Current sea mesh properties
  console.log('\n3. Primary Sea Mesh Analysis:');
  const sea = water.mesh;
  if (!sea) {
    console.log('ERROR: water.mesh is NULL!');
  } else {
    console.log('  Name:', sea.name);
    console.log('  Material Type:', sea.material.type);
    console.log('  Color:', '#' + sea.material.color.getHexString());
    console.log('  flatShading:', sea.material.flatShading);
    console.log('  vertexColors:', sea.material.vertexColors);
    console.log('  Indexed geometry:', !!sea.geometry.index);
    console.log('  Vertex count:', sea.geometry.attributes.position.count);
    console.log('  Triangle count:', sea.geometry.index ? sea.geometry.index.count / 3 : sea.geometry.attributes.position.count / 3);
  }

  // 4. Over 5 seconds: test min/max vertex Y and whether normals are updated
  console.log('\n4. Tracking vertex Y displacement & normal calculation over 5 seconds (50 frames at 0.1s dt):');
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
        if (Math.abs(norm.array[i] - initialNormals[i]) > 1e-4) {
          normalChanged = true;
          break;
        }
      }
    }

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + sea.position.y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  console.log(`  Min vertex Y over 5s: ${minY.toFixed(4)}m`);
  console.log(`  Max vertex Y over 5s: ${maxY.toFixed(4)}m`);
  console.log(`  Peak-to-peak vertex motion: ${(maxY - minY).toFixed(4)}m`);
  console.log(`  Did normals change over time?: ${normalChanged}`);

  // 5. Berthed Ship bobbing over 5 seconds
  console.log('\n5. Berthed Ship bobbing over 5 seconds:');
  const dockedShip = Array.from(fleet.ships.values()).find(s => s.docked);
  if (dockedShip) {
    let shipMinY = Infinity;
    let shipMaxY = -Infinity;
    let maxPitch = 0;
    let maxRoll = 0;

    for (let frame = 0; frame <= 50; frame++) {
      const t = frame * 0.1;
      fleet.update(0.1, t);
      const y = dockedShip.group.position.y;
      if (y < shipMinY) shipMinY = y;
      if (y > shipMaxY) shipMaxY = y;
      const pitch = Math.abs(dockedShip.group.rotation.x) * 180 / Math.PI;
      const roll = Math.abs(dockedShip.group.rotation.z) * 180 / Math.PI;
      if (pitch > maxPitch) maxPitch = pitch;
      if (roll > maxRoll) maxRoll = roll;
    }
    console.log(`  Docked Ship: ${dockedShip.name}`);
    console.log(`  Ship Min Y: ${shipMinY.toFixed(4)}m, Max Y: ${shipMaxY.toFixed(4)}m (delta = ${(shipMaxY - shipMinY).toFixed(4)}m)`);
    console.log(`  Max Pitch: ${maxPitch.toFixed(4)}°, Max Roll: ${maxRoll.toFixed(4)}°`);
  }

  process.exit(0);
}

diagnose().catch(e => {
  console.error(e);
  process.exit(1);
});
