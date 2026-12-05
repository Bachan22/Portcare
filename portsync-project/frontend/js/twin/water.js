/**
 * water.js - High-Fidelity Animated Low-Poly Ocean Surface with Near/Far LOD
 * 
 * Architecture:
 * - NEAR FIELD: High-density non-indexed grid in front of quay (6-8m cells, ~5k tris at High).
 *   Animated wave displacements with boundary amplitude envelope fading to 0 at outer 25%.
 * - FAR FIELD: Four coarse rectangles (100-150m cells) at static base water level (Y = -1.20m),
 *   seamlessly meeting the near field at 0 amplitude and fading into horizon fog at 600m+.
 * - CPU FACET SHADING: MeshBasicMaterial with vertex colors computed per-triangle from
 *   displaced vertex normals and fixed directional vector L, independent of scene lighting.
 * - SHARED WAVE STATE: Synchronized singleton waveState for getWaveHeight and getWaveSlope.
 */

import { layout } from './layout.js';

/**
 * Shared singleton wave state ensuring all callers (ships, cranes, UI)
 * sample the identical wave field without mismatched flags.
 */
export const waveState = {
  time: 0,
  isMonsoon: false,
  baseLevel: -1.20,
  ampMult: 1.0,
  speedMult: 1.0
};

/**
 * Shared mathematical wave formula.
 * Wavelengths resolved by mesh: ~60m (k=0.105), ~35m (k=0.18), ~18m (k=0.35), plus small noise.
 * Peak amplitude: ~0.50m (normal) / ~0.68m (monsoon). Crests strictly <= -0.35m, troughs >= -2.2m.
 */
export function getWaveHeight(x, z, t = waveState.time, isMonsoon = waveState.isMonsoon) {
  const ampMult = isMonsoon ? 1.35 : 1.0;
  const speedMult = isMonsoon ? 1.35 : 1.0;
  const baseAmp = 0.50 * ampMult;

  // Wave 1: Primary swell (lambda ~ 60m, k = 0.105, angle ~ 25 deg)
  const p1 = (0.044 * x + 0.095 * z) + t * 1.35 * speedMult;
  // Wave 2: Diagonal chop (lambda ~ 35m, k = 0.18, angle ~ -40 deg)
  const p2 = (-0.115 * x + 0.138 * z) + t * 1.85 * speedMult;
  // Wave 3: Surface ripple (lambda ~ 18m, k = 0.35, angle ~ 30 deg)
  const p3 = (0.175 * x + 0.303 * z) + t * 2.60 * speedMult;
  // Wave 4: Small high-frequency noise
  const p4 = (-0.280 * x - 0.210 * z) + t * 3.40 * speedMult;

  const h = (
    Math.sin(p1) * 0.50 +
    Math.sin(p2) * 0.28 +
    Math.sin(p3) * 0.14 +
    Math.sin(p4) * 0.08
  ) * baseAmp;

  return waveState.baseLevel + h;
}

/**
 * Shared wave slope calculation (finite difference) for vessel roll and pitch.
 */
export function getWaveSlope(x, z, t = waveState.time, isMonsoon = waveState.isMonsoon) {
  const eps = 0.5;
  const hL = getWaveHeight(x - eps, z, t, isMonsoon);
  const hR = getWaveHeight(x + eps, z, t, isMonsoon);
  const hD = getWaveHeight(x, z - eps, t, isMonsoon);
  const hU = getWaveHeight(x, z + eps, t, isMonsoon);

  const slopeX = (hR - hL) / (2 * eps);
  const slopeZ = (hU - hD) / (2 * eps);
  return { slopeX, slopeZ };
}

export class HarbourWater {
  constructor(scene, app) {
    this.scene = scene;
    this.app = app;
    this.THREE = (typeof window !== 'undefined' && window.THREE) ? window.THREE : (globalThis.THREE || THREE);

    this.group = new this.THREE.Group();
    this.group.name = 'harbour_water';
    this.scene.add(this.group);

    this.qualityTier = 'High';
    this.isMonsoon = false;
    this.isNight = false;
    this.isPaused = false;
    this.frameCounter = 0;
    this.internalTime = 0;
    this.lastTimestamp = (typeof performance !== 'undefined') ? performance.now() : Date.now();

    // Fixed lighting vector for CPU facet shading: normalize(-0.5, 0.8, 0.35)
    // Magnitude = sqrt(0.25 + 0.64 + 0.1225) = sqrt(1.0125) = 1.00623
    this.Lx = -0.5 / 1.00623;
    this.Ly = 0.8 / 1.00623;
    this.Lz = 0.35 / 1.00623;

    // Terminal boundary configuration: derived from berths, no magic numbers
    const terminalMinX = 0;
    const terminalMaxX = layout.totalQuayLength();

    // Near Field Bounds: rectangle in front of quay
    this.nearMinX = terminalMinX - 150; // -150m
    this.nearMaxX = terminalMaxX + 150; // 470m
    this.nearWidth = this.nearMaxX - this.nearMinX; // 620m

    this.quayZ = 20.2; // Quay edge: sea strictly seaward of this line
    this.nearMaxZ = 160.0; // 160m seaward
    this.nearDepth = this.nearMaxZ - this.quayZ; // 139.8m

    // Outer 25% boundary fade distances for seamless stitching to far field
    this.fadeWidthX = this.nearWidth * 0.25; // 155m
    this.fadeDepthZ = this.nearDepth * 0.25; // 34.95m

    // Far Field Horizon Bounds: expansive coverage eliminating visible sea edges
    this.farMinX = -1640;
    this.farMaxX = 1960;
    this.farMaxZ = 3020;

    // Meshes and materials
    this.nearMesh = null;
    this.nearGeom = null;
    this.nearPos = null;
    this.nearCol = null;
    this.nearBaseX = null;
    this.nearBaseZ = null;
    this.nearTriCount = 0;
    this.nearBaseColors = null; // Pre-calculated stable triangle base colors

    this.farMesh = null;
    this.farGeom = null;

    // Shared material with vertexColors & fog enabled
    this.material = new this.THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: true
    });

    this.initWaterSurfaces();
    this.bindVisibilityHandler();
  }

  bindVisibilityHandler() {
    if (typeof document !== 'undefined' && document.addEventListener) {
      this.handleVisibility = () => {
        this.isPaused = document.hidden;
        if (!this.isPaused) {
          this.lastTimestamp = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        }
      };
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  initWaterSurfaces() {
    this.buildNearField();
    this.buildFarField();
    this.updateFarFieldColors();
  }

  buildNearField() {
    const THREE = this.THREE;

    // Triangle & segment budgets per quality tier
    // High: ~5,000 tris (104 x 24 = 4,992 tris)
    // Medium: ~3,000 tris (82 x 18 = 2,952 tris)
    // Low: ~1,200 tris (52 x 12 = 1,248 tris)
    let segX = 104;
    let segZ = 24;
    if (this.qualityTier === 'Medium') {
      segX = 82;
      segZ = 18;
    } else if (this.qualityTier === 'Low') {
      segX = 52;
      segZ = 12;
    }

    if (this.nearGeom) this.nearGeom.dispose();

    // 1. Generate indexed plane grid and convert to Non-Indexed for sharp per-facet rendering
    const plane = new THREE.PlaneGeometry(this.nearWidth, this.nearDepth, segX, segZ);
    plane.rotateX(-Math.PI / 2);
    this.nearGeom = plane.toNonIndexed();
    plane.dispose();

    // Center geometry to near-field world coordinates
    const centerX = (this.nearMinX + this.nearMaxX) * 0.5;
    const centerZ = (this.quayZ + this.nearMaxZ) * 0.5;
    this.nearGeom.translate(centerX, 0, centerZ);

    const posAttr = this.nearGeom.attributes.position;
    const vCount = posAttr.count;
    this.nearTriCount = vCount / 3;

    // Cache typed arrays for zero-allocation per-frame updates
    this.nearBaseX = new Float32Array(vCount);
    this.nearBaseZ = new Float32Array(vCount);
    this.nearBaseColors = new Float32Array(this.nearTriCount * 3);

    for (let i = 0; i < vCount; i++) {
      this.nearBaseX[i] = posAttr.getX(i);
      this.nearBaseZ[i] = posAttr.getZ(i);
    }

    // 2. Precompute stable per-triangle base colors: mix between deep blue and light blue
    // Deep blue #2b86c5: (0.1686, 0.5255, 0.7725)
    // Light blue #7cc8ef: (0.4863, 0.7843, 0.9373)
    const colorAttr = new Float32Array(vCount * 3);

    for (let t = 0; t < this.nearTriCount; t++) {
      // Deterministic PRNG hash per triangle
      const h1 = Math.abs(Math.sin(t * 12.9898 + 78.233) * 43758.5453) % 1;
      const h2 = Math.abs(Math.cos(t * 37.719 + 23.421) * 23421.6312) % 1;

      // Stable mix between deep and light blue
      const mixRatio = h1;
      const brJitter = 0.92 + h2 * 0.16; // +/- 8% brightness variation

      const r = (0.1686 * (1 - mixRatio) + 0.4863 * mixRatio) * brJitter;
      const g = (0.5255 * (1 - mixRatio) + 0.7843 * mixRatio) * brJitter;
      const b = (0.7725 * (1 - mixRatio) + 0.9373 * mixRatio) * brJitter;

      this.nearBaseColors[t * 3] = r;
      this.nearBaseColors[t * 3 + 1] = g;
      this.nearBaseColors[t * 3 + 2] = b;

      for (let v = 0; v < 3; v++) {
        const vi = (t * 3 + v) * 3;
        colorAttr[vi] = r;
        colorAttr[vi + 1] = g;
        colorAttr[vi + 2] = b;
      }
    }

    this.nearGeom.setAttribute('color', new THREE.BufferAttribute(colorAttr, 3));
    this.nearGeom.computeBoundingBox();
    this.nearGeom.computeBoundingSphere();
    this.nearPos = this.nearGeom.attributes.position.array;
    this.nearCol = this.nearGeom.attributes.color.array;

    if (!this.nearMesh) {
      this.nearMesh = new THREE.Mesh(this.nearGeom, this.material);
      this.nearMesh.name = 'harbour_water_near';
      this.nearMesh.frustumCulled = false;
      this.group.add(this.nearMesh);
    } else {
      this.nearMesh.geometry = this.nearGeom;
      this.nearMesh.frustumCulled = false;
    }
  }

  buildFarField() {
    const THREE = this.THREE;
    if (this.farGeom) this.farGeom.dispose();

    // Four coarse surrounding rectangles (cells ~100 to 150m) sitting exactly at baseLevel (-1.20m)
    // 1. West rectangle: [farMinX .. nearMinX] x [quayZ .. nearMaxZ]
    // 2. East rectangle: [nearMaxX .. farMaxX] x [quayZ .. nearMaxZ]
    // 3. North-West seaward rectangle: [farMinX .. midX] x [nearMaxZ .. farMaxZ]
    // 4. North-East seaward rectangle: [midX .. farMaxX] x [nearMaxZ .. farMaxZ]
    const midX = (this.nearMinX + this.nearMaxX) * 0.5;

    const westWidth = this.nearMinX - this.farMinX; // 1490m -> 10 cells
    const eastWidth = this.farMaxX - this.nearMaxX; // 1490m -> 10 cells
    const shoreDepth = this.nearDepth; // 139.8m -> 1 cell
    const seawardDepth = this.farMaxZ - this.nearMaxZ; // 2860m -> 19 cells
    const northWidth = (this.farMaxX - this.farMinX) * 0.5; // 1800m -> 12 cells

    const rects = [
      { minX: this.farMinX, maxX: this.nearMinX, minZ: this.quayZ, maxZ: this.nearMaxZ, segX: 10, segZ: 1 },
      { minX: this.nearMaxX, maxX: this.farMaxX, minZ: this.quayZ, maxZ: this.nearMaxZ, segX: 10, segZ: 1 },
      { minX: this.farMinX, maxX: midX, minZ: this.nearMaxZ, maxZ: this.farMaxZ, segX: 12, segZ: 19 },
      { minX: midX, maxX: this.farMaxX, minZ: this.nearMaxZ, maxZ: this.farMaxZ, segX: 12, segZ: 19 }
    ];

    let totalTris = 0;
    rects.forEach(r => { totalTris += r.segX * r.segZ * 2; });

    const totalVerts = totalTris * 3;
    const positions = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);

    let vIdx = 0;
    const baseY = waveState.baseLevel; // Exactly -1.20m

    rects.forEach(r => {
      const dx = (r.maxX - r.minX) / r.segX;
      const dz = (r.maxZ - r.minZ) / r.segZ;

      for (let ix = 0; ix < r.segX; ix++) {
        const x0 = r.minX + ix * dx;
        const x1 = x0 + dx;

        for (let iz = 0; iz < r.segZ; iz++) {
          const z0 = r.minZ + iz * dz;
          const z1 = z0 + dz;

          // Quad split into 2 non-indexed triangles: (x0,z0)-(x1,z0)-(x0,z1) and (x1,z0)-(x1,z1)-(x0,z1)
          const quadVerts = [
            x0, baseY, z0,
            x1, baseY, z0,
            x0, baseY, z1,

            x1, baseY, z0,
            x1, baseY, z1,
            x0, baseY, z1
          ];

          for (let k = 0; k < 18; k++) {
            positions[vIdx + k] = quadVerts[k];
          }
          vIdx += 18;
        }
      }
    });

    this.farGeom = new THREE.BufferGeometry();
    this.farGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.farGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.farGeom.computeBoundingBox();
    this.farGeom.computeBoundingSphere();

    if (!this.farMesh) {
      this.farMesh = new THREE.Mesh(this.farGeom, this.material);
      this.farMesh.name = 'harbour_water_far';
      this.farMesh.frustumCulled = false;
      this.group.add(this.farMesh);
    } else {
      this.farMesh.geometry = this.farGeom;
      this.farMesh.frustumCulled = false;
    }
  }

  updateFarFieldColors() {
    if (!this.farGeom) return;

    // Horizon fade background color based on atmosphere mode
    let bgR = 0.8627, bgG = 0.9216, bgB = 0.9608; // Day sky
    if (this.isNight) {
      bgR = 0.0235; bgG = 0.0667; bgB = 0.1098; // Nocturnal sky
    } else if (this.isMonsoon) {
      bgR = 0.5529; bgG = 0.6314; bgB = 0.6902; // Overcast monsoon
    }

    const pos = this.farGeom.attributes.position.array;
    const col = this.farGeom.attributes.color.array;
    const count = pos.length / 3;

    // Ocean base palette
    let baseR = 0.22, baseG = 0.54, baseB = 0.78;
    if (this.isNight) {
      baseR *= 0.25; baseG *= 0.33; baseB *= 0.50;
    } else if (this.isMonsoon) {
      const lum = baseR * 0.299 + baseG * 0.587 + baseB * 0.114;
      baseR = (baseR * 0.6 + lum * 0.4) * 0.70;
      baseG = (baseG * 0.6 + lum * 0.4) * 0.78;
      baseB = (baseB * 0.6 + lum * 0.4) * 0.85;
    }

    for (let i = 0; i < count; i++) {
      const z = pos[i * 3 + 2];
      // Fade smoothly into background from 600m to 2400m
      const fade = Math.max(0, Math.min(1, (z - 600) / 1800));

      const r = baseR * (1 - fade) + bgR * fade;
      const g = baseG * (1 - fade) + bgG * fade;
      const b = baseB * (1 - fade) + bgB * fade;

      col[i * 3] = r;
      col[i * 3 + 1] = g;
      col[i * 3 + 2] = b;
    }

    this.farGeom.attributes.color.needsUpdate = true;
  }

  setQualityTier(tier) {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;
    this.buildNearField();
  }

  setAtmosphere(mode) {
    this.isNight = (mode === 'night');
    this.updateFarFieldColors();
  }

  setMonsoon(isMonsoon) {
    this.isMonsoon = !!isMonsoon;
    waveState.isMonsoon = this.isMonsoon;
    waveState.ampMult = this.isMonsoon ? 1.35 : 1.0;
    waveState.speedMult = this.isMonsoon ? 1.35 : 1.0;
    this.updateFarFieldColors();
  }

  /**
   * Main per-frame update loop.
   * Updates wave elevations and performs fast CPU flat facet shading in-place.
   * Zero heap allocations.
   */
  update(realTimeSec) {
    if (this.isPaused || !this.nearGeom) return;

    this.frameCounter++;
    // Low tier updates wave displacements every 2nd frame
    if (this.qualityTier === 'Low' && (this.frameCounter % 2 !== 0)) {
      return;
    }

    try {
      this._updateWaveMesh(realTimeSec);
    } catch (err) {
      // Fall back to static sea level so sea never renders half-built
      const pos = this.nearPos;
      if (pos) {
        const vCount = this.nearTriCount * 3;
        for (let i = 0; i < vCount; i++) {
          pos[i * 3 + 1] = waveState.baseLevel;
        }
        this.nearGeom.attributes.position.needsUpdate = true;
      }
      throw err;
    }
  }

  _updateWaveMesh(realTimeSec) {
    let t = realTimeSec;
    if (t === undefined || isNaN(t)) {
      const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
      const dt = Math.min(0.1, (now - this.lastTimestamp) * 0.001);
      this.internalTime += dt;
      this.lastTimestamp = now;
      t = this.internalTime;
    }
    waveState.time = t;

    const pos = this.nearPos;
    const col = this.nearCol;
    const bx = this.nearBaseX;
    const bz = this.nearBaseZ;
    const baseColors = this.nearBaseColors;
    const triCount = this.nearTriCount;

    const Lx = this.Lx;
    const Ly = this.Ly;
    const Lz = this.Lz;

    const baseLevel = waveState.baseLevel;
    const isNight = this.isNight;
    const isMonsoon = this.isMonsoon;

    // 1. Displace near-field vertices with boundary envelope
    const vCount = triCount * 3;
    for (let i = 0; i < vCount; i++) {
      const x = bx[i];
      const z = bz[i];

      // Calculate smooth envelope over outer 25% boundary
      let fx = 1.0;
      if (x < this.nearMinX + this.fadeWidthX) {
        fx = Math.max(0, (x - this.nearMinX) / this.fadeWidthX);
      } else if (x > this.nearMaxX - this.fadeWidthX) {
        fx = Math.max(0, (this.nearMaxX - x) / this.fadeWidthX);
      }

      let fz = 1.0;
      if (z > this.nearMaxZ - this.fadeDepthZ) {
        fz = Math.max(0, (this.nearMaxZ - z) / this.fadeDepthZ);
      }

      const env = (fx * fx * (3 - 2 * fx)) * (fz * fz * (3 - 2 * fz));
      const rawWave = getWaveHeight(x, z, t, isMonsoon) - baseLevel;
      pos[i * 3 + 1] = baseLevel + rawWave * env;
    }

    this.nearGeom.attributes.position.needsUpdate = true;

    // 2. Compute face normal per triangle and write CPU-shaded vertex colors
    for (let tIdx = 0; tIdx < triCount; tIdx++) {
      const i0 = tIdx * 9;
      const i1 = i0 + 3;
      const i2 = i0 + 6;

      const x0 = pos[i0], y0 = pos[i0 + 1], z0 = pos[i0 + 2];
      const x1 = pos[i1], y1 = pos[i1 + 1], z1 = pos[i1 + 2];
      const x2 = pos[i2], y2 = pos[i2 + 1], z2 = pos[i2 + 2];

      // Triangle edges: A = v1 - v0, B = v2 - v0
      const ax = x1 - x0, ay = y1 - y0, az = z1 - z0;
      const bx_ = x2 - x0, by_ = y2 - y0, bz_ = z2 - z0;

      // Cross product N = A x B
      let nx = ay * bz_ - az * by_;
      let ny = az * bx_ - ax * bz_;
      let nz = ax * by_ - ay * bx_;

      // Ensure normal points upward
      if (ny < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }

      const lenSq = nx * nx + ny * ny + nz * nz;
      if (lenSq > 0.000001) {
        const invLen = 1.0 / Math.sqrt(lenSq);
        nx *= invLen; ny *= invLen; nz *= invLen;
      } else {
        nx = 0; ny = 1; nz = 0;
      }

      // Light factor: clamp(1 + 3.5 * (dot(faceNormal, L) - L.y), 0.72, 1.28)
      const dotL = nx * Lx + ny * Ly + nz * Lz;
      let lightFactor = 1.0 + 3.5 * (dotL - Ly);
      if (lightFactor < 0.72) lightFactor = 0.72;
      else if (lightFactor > 1.28) lightFactor = 1.28;

      // Stable base color
      const cbIdx = tIdx * 3;
      let r = baseColors[cbIdx];
      let g = baseColors[cbIdx + 1];
      let b = baseColors[cbIdx + 2];

      // High crest brightening
      const avgY = (y0 + y1 + y2) * 0.333333;
      if (avgY > -1.0) {
        const crestFactor = Math.min(1.0, (avgY - (-1.0)) * 1.8);
        r += (0.85 - r) * crestFactor * 0.35;
        g += (0.95 - g) * crestFactor * 0.35;
        b += (1.00 - b) * crestFactor * 0.35;
      }

      // Apply facet light contrast
      r *= lightFactor;
      g *= lightFactor;
      b *= lightFactor;

      // Atmosphere tinting
      if (isNight) {
        r *= 0.25; g *= 0.33; b *= 0.50;
      } else if (isMonsoon) {
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        r = (r * 0.60 + lum * 0.40) * 0.70;
        g = (g * 0.60 + lum * 0.40) * 0.78;
        b = (b * 0.60 + lum * 0.40) * 0.85;
      }

      // Clamp color channels
      if (r > 1) r = 1; else if (r < 0) r = 0;
      if (g > 1) g = 1; else if (g < 0) g = 0;
      if (b > 1) b = 1; else if (b < 0) b = 0;

      // Write to all 3 vertices of triangle
      col[i0] = r; col[i0 + 1] = g; col[i0 + 2] = b;
      col[i1] = r; col[i1 + 1] = g; col[i1 + 2] = b;
      col[i2] = r; col[i2 + 1] = g; col[i2 + 2] = b;
    }

    this.nearGeom.attributes.color.needsUpdate = true;
  }

  dispose() {
    if (typeof document !== 'undefined' && document.removeEventListener && this.handleVisibility) {
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    this.scene.remove(this.group);
    if (this.nearGeom) this.nearGeom.dispose();
    if (this.farGeom) this.farGeom.dispose();
    if (this.material) this.material.dispose();

    this.nearMesh = null;
    this.farMesh = null;
    this.nearGeom = null;
    this.farGeom = null;
    this.material = null;
    this.nearPos = null;
    this.nearCol = null;
    this.nearBaseX = null;
    this.nearBaseZ = null;
    this.nearBaseColors = null;
  }
}
