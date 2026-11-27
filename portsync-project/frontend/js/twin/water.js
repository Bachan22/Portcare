/**
 * water.js - Animated Harbour Basin Water Surface
 * Strictly confined to the SEAWARD side of the quay wall (Z >= 20, Y = -0.6).
 * Zero water inside the terminal, between berths, or under the yard.
 * Lightweight vertex displacement, quay surf foam strip, and 60 FPS performance.
 */

export class HarbourWater {
  constructor(scene) {
    this.scene = scene;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);

    this.group = new this.THREE.Group();
    this.group.name = 'harbour_water';
    this.scene.add(this.group);

    this.initWaterPlane();
    this.initFoamStrip();
  }

  initWaterPlane() {
    const THREE = this.THREE;

    // Sea basin geometry: strictly seaward side!
    // Quay edge sits at Z = 20. With depth = 400m and center Z = 220,
    // the water plane spans exactly from Z = 20 to Z = 420.
    const width = 700;
    const depth = 400;
    this.geom = new THREE.PlaneGeometry(width, depth, 36, 26);
    this.geom.rotateX(-Math.PI / 2);

    // Save baseline vertex heights for gentle wave modulation
    const pos = this.geom.attributes.position;
    this.baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.baseY[i] = pos.getY(i);
    }

    // Material: coastal harbour water slightly below quay level (Y = -0.6)
    this.material = new THREE.MeshLambertMaterial({
      color: 0x16425b,
      transparent: true,
      opacity: 0.88,
      flatShading: true
    });

    this.mesh = new THREE.Mesh(this.geom, this.material);
    this.mesh.position.set(160, -0.6, 220);
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
  }

  initFoamStrip() {
    const THREE = this.THREE;

    // White surf/foam strip hugging the quay wall (Z = 20.8)
    const foamGeom = new THREE.PlaneGeometry(420, 2.5);
    foamGeom.rotateX(-Math.PI / 2);

    this.foamMat = new THREE.MeshBasicMaterial({
      color: 0xe2f3f5,
      transparent: true,
      opacity: 0.55
    });

    this.foamMesh = new THREE.Mesh(foamGeom, this.foamMat);
    this.foamMesh.position.set(160, -0.4, 21.3);
    this.group.add(this.foamMesh);
  }

  update(timeSec) {
    if (!this.geom) return;

    // Gentle hydrodynamic wave undulation
    const pos = this.geom.attributes.position;
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const u = pos.getX(i) * 0.04;
      const v = pos.getZ(i) * 0.05;
      const wave = Math.sin(u + timeSec * 1.4) * 0.35 + Math.cos(v + timeSec * 1.8) * 0.25;
      pos.setY(i, this.baseY[i] + wave);
    }
    pos.needsUpdate = true;
    this.geom.computeVertexNormals();

    // Pulse foam strip opacity
    if (this.foamMat) {
      this.foamMat.opacity = 0.45 + 0.25 * Math.sin(timeSec * 2.2);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    if (this.geom) this.geom.dispose();
    if (this.material) this.material.dispose();
    if (this.foamMat) this.foamMat.dispose();
  }
}
