/**
 * water.js - Animated Harbour Basin Water Surface
 * Lightweight vertex displacement, quay foam strip, and ship wake effects.
 * Designed to hit 60 FPS on integrated graphics without heavy render targets.
 */

export class HarbourWater {
  constructor(scene) {
    this.scene = scene;
    this.THREE = window.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'harbour_water';
    this.scene.add(this.group);

    this.initWaterPlane();
    this.initFoamStrip();
  }

  initWaterPlane() {
    const THREE = this.THREE;

    // Water basin geometry: 480m wide, 350m deep, 32x24 segments for gentle waves
    const width = 500;
    const depth = 350;
    this.geom = new THREE.PlaneGeometry(width, depth, 36, 26);
    this.geom.rotateX(-Math.PI / 2);

    // Save baseline vertex heights for wave modulation
    const pos = this.geom.attributes.position;
    this.baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.baseY[i] = pos.getY(i);
    }

    // Material: calm deep coastal water
    this.material = new THREE.MeshLambertMaterial({
      color: 0x16425b,
      transparent: true,
      opacity: 0.88,
      flatShading: true
    });

    this.mesh = new THREE.Mesh(this.geom, this.material);
    this.mesh.position.set(130, -0.6, 180);
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
  }

  initFoamStrip() {
    const THREE = this.THREE;

    // White surf/foam strip along quay edge (Z = 20.5)
    const foamGeom = new THREE.PlaneGeometry(320, 2.8);
    foamGeom.rotateX(-Math.PI / 2);

    this.foamMat = new THREE.MeshBasicMaterial({
      color: 0xe2f3f5,
      transparent: true,
      opacity: 0.55
    });

    this.foamMesh = new THREE.Mesh(foamGeom, this.foamMat);
    this.foamMesh.position.set(140, -0.4, 21.6);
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
