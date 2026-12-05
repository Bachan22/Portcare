/**
 * engine.js - Three.js WebGL Engine with Adaptive Quality & Lifecycle Management
 * Strict performance budget: <= 150 draw calls, <= 120k triangles, capped pixel ratio.
 */

export class TwinEngine {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.options = options;
    this.THREE = window.THREE;
    if (!this.THREE) {
      throw new Error('Three.js library is not loaded');
    }

    this.qualityTier = 'High'; // High, Medium, Low
    this.fpsHistory = [];
    this.lastFrameTime = performance.now();
    this.lastCompletedFrameAt = performance.now();
    this.frameCount = 0;
    this.errorLogTimestamps = Object.create(null);
    this.fps = 60;
    this.highFpsDuration = 0;
    this.isPaused = (typeof document !== 'undefined') ? !!document.hidden : false;
    this.isDisposed = false;
    this.realTimeSec = 0;
    this.rafId = null;
    this.speedMultiplier = 1;
    this.showStats = false;

    // Callbacks
    this.onUpdate = options.onUpdate || (() => {});
    this.onTierChange = options.onTierChange || (() => {});

    this.init();
  }

  init() {
    const THREE = this.THREE;
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 500;

    // 1. Scene - Deep Maritime Command Center Atmosphere (#071321)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071321);
    this.fogDay = new THREE.FogExp2(0x071321, 0.0012);
    this.fogNight = new THREE.FogExp2(0x030810, 0.0018);
    this.scene.fog = this.fogDay;

    // 2. Camera: far plane covers expansive 3000m+ ocean basin smoothly fading into fog
    this.camera = new THREE.PerspectiveCamera(45, width / height, 1, 3500);
    this.camera.position.set(160, 115, 160);

    // 3. Renderer with strict budgets
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        precision: 'mediump'
      });
    } catch (e) {
      throw new Error('WebGL not supported: ' + e.message);
    }

    this.maxPixelRatio = 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputEncoding = THREE.sRGBEncoding;

    // Clear container and append canvas
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';

    // 4. Controls
    if (THREE.OrbitControls) {
      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.maxPolarAngle = Math.PI / 2.05; // Prevent camera going under water
      this.controls.minDistance = 15;
      this.controls.maxDistance = 600;
      this.controls.target.set(160, 0, 0);
      this.controls.update();
    }

    // 5. Lighting: 1 Hemisphere + 1 Directional Sun (Strict budget)
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x446688, 0.75);
    this.hemiLight.position.set(0, 150, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 1.1);
    this.sunLight.position.set(120, 180, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 450;
    const d = 160;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // 6. Stats HUD Overlay (toggled via P key)
    this.createStatsOverlay();

    // 7. Event Listeners
    this.handleResize = this.onResize.bind(this);
    this.handleVisibility = this.onVisibilityChange.bind(this);
    this.handleContextLost = this.onContextLost.bind(this);
    this.handleContextRestored = this.onContextRestored.bind(this);

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Start render loop
    this.animate = this.renderLoop.bind(this);
    this.rafId = requestAnimationFrame(this.animate);
  }

  createStatsOverlay() {
    this.statsEl = document.createElement('div');
    this.statsEl.id = 'twin-stats-overlay';
    this.statsEl.style.cssText = `
      position: absolute; bottom: 12px; left: 12px; z-index: 20;
      background: rgba(8, 24, 38, 0.88); border: 1px solid rgba(43, 212, 232, 0.35);
      border-radius: 6px; padding: 6px 10px; font-family: 'JetBrains Mono', monospace;
      font-size: 11px; color: #2bd4e8; pointer-events: none; line-height: 1.4;
      display: none; backdrop-filter: blur(4px); box-shadow: 0 4px 12px rgba(0,0,0,0.4);
    `;
    this.container.style.position = 'relative';
    this.container.appendChild(this.statsEl);
  }

  toggleStats(force) {
    this.showStats = (force !== undefined) ? force : !this.showStats;
    if (this.statsEl) {
      this.statsEl.style.display = this.showStats ? 'block' : 'none';
    }
  }

  logRateLimited(key, err) {
    const now = performance.now();
    const last = this.errorLogTimestamps[key] || 0;
    if (last === 0 || (now - last) >= 5000) {
      this.errorLogTimestamps[key] = now;
      console.error(`[TwinEngine:${key}]`, err);
    }
  }

  restartLoop() {
    if (this.isDisposed) return;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.isPaused = false;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  renderLoop(now) {
    if (this.isDisposed) return;

    // Schedule next frame FIRST so no exception can ever kill the render loop
    this.rafId = requestAnimationFrame(this.animate);

    if (typeof document !== 'undefined' && !document.hidden && this.isPaused) {
      this.isPaused = false;
      this.lastFrameTime = now;
    }

    if (!this.isPaused) {
      const dtMs = Math.max(0, now - this.lastFrameTime);
      const realDt = Math.min(0.1, dtMs / 1000);
      this.realTimeSec += realDt;
      const dt = Math.min(0.1, realDt * this.speedMultiplier);
      this.lastFrameTime = now;

      if (dtMs > 0) {
        const currentFps = 1000 / dtMs;
        this.fpsHistory.push(currentFps);
        if (this.fpsHistory.length > 30) this.fpsHistory.shift();
        this.fps = Math.round(this.fpsHistory.reduce((a, b) => a + b, 0) / this.fpsHistory.length);
      }

      try {
        this.checkAdaptiveQuality(dt);
      } catch (err) {
        this.logRateLimited('adaptiveQuality', err);
      }

      try {
        if (this.controls) this.controls.update();
      } catch (err) {
        this.logRateLimited('controls', err);
      }

      try {
        this.onUpdate(dt, now, this.realTimeSec);
      } catch (err) {
        this.logRateLimited('onUpdate', err);
      }

      try {
        if (this.renderer && this.scene && this.camera) {
          this.renderer.render(this.scene, this.camera);
        }
      } catch (err) {
        this.logRateLimited('render', err);
      }

      try {
        if (this.showStats && this.statsEl && this.renderer) {
          const info = this.renderer.info;
          this.statsEl.innerHTML = `
            <div>FPS: <b style="color:${this.fps >= 50 ? '#00e5a3' : this.fps >= 30 ? '#ffb020' : '#ff4d4f'}">${this.fps}</b> (${this.qualityTier})</div>
            <div>Calls: ${info.render.calls} / 150 · Tris: ${(info.render.triangles / 1000).toFixed(1)}k</div>
            <div>Geom: ${info.memory.geometries} · Tex: ${info.memory.textures}</div>
          `;
        }
      } catch (err) {
        this.logRateLimited('stats', err);
      }

      this.frameCount++;
      this.lastCompletedFrameAt = performance.now();
    }
  }

  checkAdaptiveQuality(dt) {
    if (this.fps < 40) {
      if (this.qualityTier === 'High') {
        this.setQualityTier('Medium');
      } else if (this.qualityTier === 'Medium') {
        this.setQualityTier('Low');
      }
      this.highFpsDuration = 0;
    } else if (this.fps >= 58) {
      this.highFpsDuration += dt;
      if (this.highFpsDuration > 10) {
        if (this.qualityTier === 'Low') {
          this.setQualityTier('Medium');
        } else if (this.qualityTier === 'Medium') {
          this.setQualityTier('High');
        }
        this.highFpsDuration = 0;
      }
    } else {
      this.highFpsDuration = 0;
    }
  }

  setQualityTier(tier) {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;

    if (tier === 'Low') {
      this.renderer.setPixelRatio(1.0);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (tier === 'Medium') {
      this.renderer.setPixelRatio(1.0);
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 512;
      this.sunLight.shadow.mapSize.height = 512;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 1024;
      this.sunLight.shadow.mapSize.height = 1024;
    }

    if (this.onTierChange) this.onTierChange(tier);
  }

  setAtmosphere(mode) {
    const THREE = this.THREE;
    if (mode === 'night') {
      this.scene.background = new THREE.Color(0x030810);
      this.scene.fog = this.fogNight;
      this.hemiLight.color.setHex(0x10243a);
      this.hemiLight.groundColor.setHex(0x07111c);
      this.hemiLight.intensity = 0.45;
      this.sunLight.color.setHex(0x2bd4e8);
      this.sunLight.intensity = 0.4;
    } else {
      this.scene.background = new THREE.Color(0x071321);
      this.scene.fog = this.fogDay;
      this.hemiLight.color.setHex(0xe0f2fe);
      this.hemiLight.groundColor.setHex(0x0b1f33);
      this.hemiLight.intensity = 0.95;
      this.sunLight.color.setHex(0xbae6fd);
      this.sunLight.intensity = 1.2;
    }
  }

  onResize() {
    if (!this.container || !this.renderer || !this.camera) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  onVisibilityChange() {
    this.isPaused = document.hidden;
    if (!this.isPaused) {
      this.lastFrameTime = performance.now();
    }
  }

  onContextLost(event) {
    event.preventDefault();
    console.warn('WebGL Context Lost in PortSync Digital Twin');
    cancelAnimationFrame(this.rafId);
    if (this.options.onContextLost) this.options.onContextLost();
  }

  onContextRestored() {
    console.log('WebGL Context Restored');
    this.init();
    if (this.options.onContextRestored) this.options.onContextRestored();
  }

  dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    if (this.renderer && this.renderer.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    if (this.controls) this.controls.dispose();

    // Traverse scene and dispose geometries, materials and textures
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => {
              if (m.map) m.map.dispose();
              m.dispose();
            });
          } else {
            if (obj.material.map) obj.material.map.dispose();
            obj.material.dispose();
          }
        }
      });
    }

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }

    this.scene = null;
    this.camera = null;
    this.renderer = null;
  }
}
