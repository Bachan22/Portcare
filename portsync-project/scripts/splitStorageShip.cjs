/**
 * splitStorageShip.cjs - One-time Node script to classify and separate Storage Ship GLB
 * Groups 150 meshes into Quay, Ship, QuayCrane, Truck, Warehouse,
 * removes all BakedContainer meshes, and writes storage_ship_separated.glb.
 */

const fs = require('fs');
const path = require('path');

const inputPath = path.resolve('portsync-project/frontend/models/Ships/Storage Ship by Alex Safayan - bzRjbJ74JCr.glb');
const outputPath = path.resolve('portsync-project/frontend/models/Ships/storage_ship_separated.glb');

console.log('Reading GLB from:', inputPath);
const buf = fs.readFileSync(inputPath);

const magic = buf.readUInt32LE(0);
const version = buf.readUInt32LE(4);
const totalLength = buf.readUInt32LE(8);
const chunk0Length = buf.readUInt32LE(12);
const chunk0Type = buf.readUInt32LE(16);

if (chunk0Type !== 0x4E4F534A) {
  console.error('Invalid GLB: Chunk 0 is not JSON');
  process.exit(1);
}

const gltf = JSON.parse(buf.toString('utf8', 20, 20 + chunk0Length));
const binChunkOffset = 20 + chunk0Length;
const binChunk = buf.subarray(binChunkOffset);

console.log(`GLTF parsed. Nodes: ${gltf.nodes.length}, Meshes: ${gltf.meshes.length}`);

// 18 Baked Containers + 1 Baked Water mesh (mesh 0) to be completely removed
const bakedContainerIndices = new Set([
  37, 38, 45, 56, 70, 71, 72, 73, 75, 76, 79, 81, 82, 85, 91, 92, 131, 133
]);
const bakedWaterIndices = new Set([0]);

// Classification mapping for all 150 meshes (Quay has NO baked water)
const quayIndices = new Set([
  1, 2, 3, 4, 5, 6, 7, 39, 40, 41, 42, 43, 44, 46, 47, 48, 49, 74, 77, 78, 80, 83, 87, 88, 89, 90, 103
]);

const craneIndices = new Set([
  8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 137, 138, 139, 140, 141
]);

const truckIndices = new Set([
  // Truck 1 (Single, clean terminal tractor):
  50, 51, 52, 53, 54, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 84, 86
]);

const truck2Indices = new Set([
  // Truck 2:
  105, 107, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130
]);

const warehouseIndices = new Set([
  93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 104, 106, 108, 109, 110, 111, 112
]);

const shipIndices = new Set([
  132, 134, 135, 136, 142, 143, 144, 145, 146, 147, 148, 149
]);

// Verify complete classification
const unclassified = [];
for (let i = 0; i < gltf.nodes.length; i++) {
  if (
    !quayIndices.has(i) &&
    !craneIndices.has(i) &&
    !truckIndices.has(i) &&
    !truck2Indices.has(i) &&
    !warehouseIndices.has(i) &&
    !shipIndices.has(i) &&
    !bakedContainerIndices.has(i) &&
    !bakedWaterIndices.has(i)
  ) {
    unclassified.push(i);
  }
}

console.log('--- Classification Summary ---');
console.log('Quay meshes:', quayIndices.size);
console.log('QuayCrane meshes:', craneIndices.size);
console.log('Truck meshes (Truck 1):', truckIndices.size);
console.log('Truck 2 meshes:', truck2Indices.size);
console.log('Warehouse meshes:', warehouseIndices.size);
console.log('Ship meshes:', shipIndices.size);
console.log('Baked Containers removed:', bakedContainerIndices.size);
console.log('Baked Water removed:', bakedWaterIndices.size);
console.log('Total accounted for:', quayIndices.size + craneIndices.size + truckIndices.size + truck2Indices.size + warehouseIndices.size + shipIndices.size + bakedContainerIndices.size + bakedWaterIndices.size);
console.log('Unclassified meshes:', unclassified.length, unclassified);

if (unclassified.length > 0) {
  console.error('Stopping: unclassified meshes detected!');
  process.exit(1);
}

// Calculate bounding box centers for each group to establish a sensible local pivot
function getGroupCenter(indices) {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (const idx of indices) {
    const mesh = gltf.meshes[idx];
    if (!mesh) continue;
    mesh.primitives.forEach(p => {
      const posAcc = gltf.accessors[p.attributes.POSITION];
      if (posAcc && posAcc.min && posAcc.max) {
        for (let i = 0; i < 3; i++) {
          min[i] = Math.min(min[i], posAcc.min[i]);
          max[i] = Math.max(max[i], posAcc.max[i]);
        }
      }
    });
  }
  return {
    center: min.map((v, i) => (v + max[i]) / 2),
    min,
    max,
    size: max.map((v, i) => max[i] - min[i])
  };
}

const quayStats = getGroupCenter(quayIndices);
const craneStats = getGroupCenter(craneIndices);
const truckStats = getGroupCenter(truckIndices);
const warehouseStats = getGroupCenter(warehouseIndices);
const shipStats = getGroupCenter(shipIndices);

console.log('\n--- Group Bounding Boxes ---');
console.log('Quay:', quayStats.size.map(v => v.toFixed(2)));
console.log('QuayCrane:', craneStats.size.map(v => v.toFixed(2)));
console.log('Truck:', truckStats.size.map(v => v.toFixed(2)));
console.log('Warehouse:', warehouseStats.size.map(v => v.toFixed(2)));
console.log('Ship:', shipStats.size.map(v => v.toFixed(2)));

// Create 5 clean top-level parent nodes
const quayNodeIdx = gltf.nodes.length;
gltf.nodes.push({
  name: 'Quay',
  children: Array.from(quayIndices)
});

const craneNodeIdx = gltf.nodes.length;
gltf.nodes.push({
  name: 'QuayCrane',
  children: Array.from(craneIndices)
});

const truckNodeIdx = gltf.nodes.length;
gltf.nodes.push({
  name: 'Truck',
  children: Array.from(truckIndices)
});

const truck2NodeIdx = gltf.nodes.length;
gltf.nodes.push({
  name: 'Truck2',
  children: Array.from(truck2Indices)
});

const warehouseNodeIdx = gltf.nodes.length;
gltf.nodes.push({
  name: 'Warehouse',
  children: Array.from(warehouseIndices)
});

const shipNodeIdx = gltf.nodes.length;
gltf.nodes.push({
  name: 'Ship',
  children: Array.from(shipIndices)
});

// Update the default scene to contain ONLY these named top-level nodes
gltf.scenes = gltf.scenes || [{}];
const activeSceneIdx = gltf.scene || 0;
gltf.scenes[activeSceneIdx].nodes = [
  quayNodeIdx,
  shipNodeIdx,
  craneNodeIdx,
  truckNodeIdx,
  truck2NodeIdx,
  warehouseNodeIdx
];
gltf.scenes[activeSceneIdx].name = 'SeparatedPortScene';

// Encode JSON chunk with 4-byte alignment
const newJsonStr = JSON.stringify(gltf);
let newJsonLen = Buffer.byteLength(newJsonStr, 'utf8');
const pad = (4 - (newJsonLen % 4)) % 4;
const paddedJsonStr = newJsonStr + ' '.repeat(pad);
newJsonLen += pad;

const newChunk0 = Buffer.alloc(8 + newJsonLen);
newChunk0.writeUInt32LE(newJsonLen, 0);
newChunk0.writeUInt32LE(0x4E4F534A, 4); // "JSON"
newChunk0.write(paddedJsonStr, 8, 'utf8');

const newTotalLen = 12 + newChunk0.length + binChunk.length;
const newHeader = Buffer.alloc(12);
newHeader.writeUInt32LE(magic, 0);
newHeader.writeUInt32LE(version, 4);
newHeader.writeUInt32LE(newTotalLen, 8);

const finalGlbBuf = Buffer.concat([newHeader, newChunk0, binChunk]);

fs.writeFileSync(outputPath, finalGlbBuf);
console.log(`\n[SUCCESS] Clean separated GLB created at: ${outputPath}`);
console.log(`Final file size: ${(finalGlbBuf.length / 1024).toFixed(1)} KB`);
console.log(`Top-level nodes in scene: Quay, Ship, QuayCrane, Truck, Warehouse`);
console.log(`All 18 baked containers successfully removed!`);
