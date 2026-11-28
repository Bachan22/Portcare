/**
 * ui.js - Control Room Chrome, Toolbar, Atmosphere Toggles & Fallback
 * Harbour Signal aesthetics: preset camera buttons [1-5], layer switches, night/monsoon toggles.
 */

export class TwinUI {
  constructor(twinApp) {
    this.app = twinApp;
    this.THREE = window.THREE;

    this.isNight = false;
    this.isMonsoon = false;
    this.monsoonParticles = null;

    this.initToolbar();
    this.initShortcutsHelp();
    this.initKeybindings();
  }

  initToolbar() {
    this.toolbarEl = document.createElement('div');
    this.toolbarEl.id = 'twin-control-toolbar';
    this.toolbarEl.style.cssText = `
      position: absolute; top: 12px; left: 12px; z-index: 20;
      display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
      background: rgba(8, 24, 38, 0.88); border: 1px solid rgba(43, 212, 232, 0.35);
      border-radius: 8px; padding: 6px 10px; backdrop-filter: blur(8px);
      box-shadow: 0 8px 24px rgba(0,0,0,0.5); font-family: 'IBM Plex Sans', sans-serif;
    `;

    this.toolbarEl.innerHTML = `
      <!-- Camera Presets -->
      <div style="display:flex;gap:4px;border-right:1px solid #1f364d;padding-right:8px">
        <button class="btn btn-secondary sm" data-cam="overview" title="Full port overview [1]" style="font-size:11px;padding:3px 7px">Overview [1]</button>
        <button class="btn btn-secondary sm" data-cam="quay" title="Quay & STS cranes [2]" style="font-size:11px;padding:3px 7px">Quay [2]</button>
        <button class="btn btn-secondary sm" data-cam="yard" title="Container yard [3]" style="font-size:11px;padding:3px 7px">Yard [3]</button>
        <button class="btn btn-secondary sm" data-cam="rail" title="Rail & dispatches [4]" style="font-size:11px;padding:3px 7px">Rail [4]</button>
        <button class="btn btn-secondary sm" data-cam="topdown" title="Top-down map [5]" style="font-size:11px;padding:3px 7px">Top [5]</button>
      </div>

      <!-- Color Mode Dropdown -->
      <div style="display:flex;align-items:center;gap:4px;border-right:1px solid #1f364d;padding-right:8px">
        <span style="font-size:11px;color:#8a99a8">Color:</span>
        <select id="twin-color-mode-sel" style="background:#0f3552;color:#fff;border:1px solid #1f364d;border-radius:4px;font-size:11px;padding:2px 4px">
          <option value="stage">By Stage</option>
          <option value="cargo">By Cargo</option>
          <option value="priority">By Priority</option>
        </select>
      </div>

      <!-- Atmosphere switches -->
      <div style="display:flex;gap:4px;border-right:1px solid #1f364d;padding-right:8px">
        <button class="btn btn-secondary sm" id="twin-night-btn" style="font-size:11px;padding:3px 7px" title="Toggle night shift lighting">🌙 Night</button>
        <button class="btn btn-secondary sm" id="twin-monsoon-btn" style="font-size:11px;padding:3px 7px" title="Toggle monsoon rain & fog">🌧️ Monsoon</button>
      </div>

      <!-- Speed Control -->
      <div style="display:flex;align-items:center;gap:3px;border-right:1px solid #1f364d;padding-right:8px">
        <button class="btn btn-secondary sm" data-spd="1" style="font-size:10.5px;padding:2px 5px">1x</button>
        <button class="btn btn-secondary sm" data-spd="2" style="font-size:10.5px;padding:2px 5px">2x</button>
        <button class="btn btn-secondary sm" data-spd="4" style="font-size:10.5px;padding:2px 5px">4x</button>
      </div>

      <!-- Scenario Builder Trigger -->
      <button class="btn btn-primary sm" id="twin-open-scenario-btn" style="font-size:11px;padding:3px 9px">
        ⚡ Scenario Builder
      </button>

      <!-- Keyboard Help -->
      <button class="cmd-icon-btn" id="twin-help-btn" style="font-size:12px;padding:2px 6px" title="Shortcuts [?]">?</button>
    `;

    this.app.container.appendChild(this.toolbarEl);
    this.wireToolbarEvents();
  }

  wireToolbarEvents() {
    // Camera Presets
    const camButtons = this.toolbarEl.querySelectorAll('[data-cam]');
    camButtons.forEach(b => {
      b.onclick = () => this.setCameraPreset(b.getAttribute('data-cam'));
    });

    // Color Mode
    const colorSel = this.toolbarEl.querySelector('#twin-color-mode-sel');
    if (colorSel) {
      colorSel.onchange = () => {
        if (this.app.containers) {
          this.app.containers.setColorMode(colorSel.value);
        }
      };
    }

    // Night Toggle
    const nightBtn = this.toolbarEl.querySelector('#twin-night-btn');
    if (nightBtn) {
      nightBtn.onclick = () => this.toggleNight();
    }

    // Monsoon Toggle
    const monsoonBtn = this.toolbarEl.querySelector('#twin-monsoon-btn');
    if (monsoonBtn) {
      monsoonBtn.onclick = () => this.toggleMonsoon();
    }

    // Speed Controls
    const spdButtons = this.toolbarEl.querySelectorAll('[data-spd]');
    spdButtons.forEach(b => {
      b.onclick = () => {
        const spd = parseFloat(b.getAttribute('data-spd'));
        if (this.app.orchestrator) this.app.orchestrator.setSpeed(spd);
      };
    });

    // Scenario Builder
    const scenBtn = this.toolbarEl.querySelector('#twin-open-scenario-btn');
    if (scenBtn) {
      scenBtn.onclick = () => {
        if (this.app.scenario) this.app.scenario.open();
      };
    }

    // Help Button
    const helpBtn = this.toolbarEl.querySelector('#twin-help-btn');
    if (helpBtn) {
      helpBtn.onclick = () => this.toggleHelp();
    }
  }

  setCameraPreset(preset) {
    if (!this.app.engine || !this.app.engine.controls) return;
    const cam = this.app.engine.camera;
    const ctrl = this.app.engine.controls;

    switch (preset) {
      case 'overview':
        cam.position.set(160, 115, 160);
        ctrl.target.set(160, 0, 0);
        break;
      case 'quay':
        cam.position.set(160, 32, 62);
        ctrl.target.set(160, 8, 20);
        break;
      case 'yard':
        cam.position.set(160, 50, -10);
        ctrl.target.set(160, 0, -35);
        break;
      case 'rail':
        cam.position.set(160, 32, -45);
        ctrl.target.set(160, 0, -75);
        break;
      case 'topdown':
        cam.position.set(160, 220, 0.1);
        ctrl.target.set(160, 0, -25);
        break;
    }
    ctrl.update();
  }

  toggleNight() {
    this.isNight = !this.isNight;
    const btn = this.toolbarEl.querySelector('#twin-night-btn');
    if (btn) {
      btn.style.background = this.isNight ? '#ff6a1f' : '';
      btn.style.color = this.isNight ? '#fff' : '';
    }
    if (this.app.engine) {
      this.app.engine.setAtmosphere(this.isNight ? 'night' : 'day');
    }
    if (this.app.water) {
      this.app.water.setAtmosphere(this.isNight ? 'night' : 'day');
    }
  }

  toggleMonsoon() {
    this.isMonsoon = !this.isMonsoon;
    const btn = this.toolbarEl.querySelector('#twin-monsoon-btn');
    if (btn) {
      btn.style.background = this.isMonsoon ? '#2bd4e8' : '';
      btn.style.color = this.isMonsoon ? '#081826' : '';
    }

    if (this.app.vehicles) {
      this.app.vehicles.isMonsoon = this.isMonsoon;
    }
    if (this.app.water) {
      this.app.water.setMonsoon(this.isMonsoon);
    }
    if (this.app.fleet) {
      this.app.fleet.setMonsoon(this.isMonsoon);
    }

    const THREE = this.THREE;
    if (this.isMonsoon) {
      // Create rain particle system
      const rainCount = 1200;
      const rainGeom = new THREE.BufferGeometry();
      const pos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount * 3; i += 3) {
        pos[i] = (Math.random() - 0.5) * 400 + 120;
        pos[i + 1] = Math.random() * 100;
        pos[i + 2] = (Math.random() - 0.5) * 300;
      }
      rainGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const rainMat = new THREE.PointsMaterial({
        color: 0x90caf9,
        size: 0.8,
        transparent: true,
        opacity: 0.6
      });
      this.monsoonParticles = new THREE.Points(rainGeom, rainMat);
      this.app.engine.scene.add(this.monsoonParticles);
    } else {
      if (this.monsoonParticles) {
        this.app.engine.scene.remove(this.monsoonParticles);
        this.monsoonParticles.geometry.dispose();
        this.monsoonParticles.material.dispose();
        this.monsoonParticles = null;
      }
    }
  }

  updateMonsoon(dt) {
    if (this.monsoonParticles && this.monsoonParticles.geometry) {
      const pos = this.monsoonParticles.geometry.attributes.position;
      const count = pos.count;
      for (let i = 0; i < count; i++) {
        let y = pos.getY(i) - 120 * dt;
        if (y < 0) y = 100;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
  }

  initShortcutsHelp() {
    this.helpModal = document.createElement('div');
    this.helpModal.id = 'twin-shortcuts-modal';
    this.helpModal.style.cssText = `
      position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 55;
      background: rgba(4, 12, 20, 0.85); backdrop-filter: blur(8px);
      display: none; align-items: center; justify-content: center;
    `;
    this.helpModal.innerHTML = `
      <div style="background:#081826;border:1px solid #2bd4e8;border-radius:8px;padding:20px;width:min(420px,90vw);color:#fff">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <h3 style="margin:0;color:#2bd4e8;font-size:15px">⌨️ Keyboard Shortcuts</h3>
          <button id="twin-close-help-btn" style="background:none;border:none;color:#8a99a8;font-size:18px;cursor:pointer">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;font-size:12.5px;font-family:'JetBrains Mono',monospace">
          <div style="display:flex;justify-content:space-between"><span>1 - 5</span><span style="color:#2bd4e8">Camera Presets (Overview, Quay, Yard...)</span></div>
          <div style="display:flex;justify-content:space-between"><span>P</span><span style="color:#2bd4e8">Toggle Performance Stats HUD</span></div>
          <div style="display:flex;justify-content:space-between"><span>Space</span><span style="color:#2bd4e8">Pause / Resume Simulation</span></div>
          <div style="display:flex;justify-content:space-between"><span>Esc</span><span style="color:#2bd4e8">Close Inspector / Deselect</span></div>
          <div style="display:flex;justify-content:space-between"><span>?</span><span style="color:#2bd4e8">Toggle this Help</span></div>
        </div>
      </div>
    `;
    this.app.container.appendChild(this.helpModal);

    const closeBtn = this.helpModal.querySelector('#twin-close-help-btn');
    if (closeBtn) closeBtn.onclick = () => this.toggleHelp(false);
  }

  toggleHelp(force) {
    const isVisible = (force !== undefined) ? force : (this.helpModal.style.display !== 'flex');
    this.helpModal.style.display = isVisible ? 'flex' : 'none';
  }

  initKeybindings() {
    this.keyHandler = (e) => {
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) {
        return;
      }

      if (e.key === '1') this.setCameraPreset('overview');
      else if (e.key === '2') this.setCameraPreset('quay');
      else if (e.key === '3') this.setCameraPreset('yard');
      else if (e.key === '4') this.setCameraPreset('rail');
      else if (e.key === '5') this.setCameraPreset('topdown');
      else if (e.key === 'p' || e.key === 'P') {
        if (this.app.engine) this.app.engine.toggleStats();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (this.app.orchestrator) {
          const paused = !this.app.orchestrator.isPaused;
          this.app.orchestrator.setPaused(paused);
        }
      } else if (e.key === '?') {
        this.toggleHelp();
      } else if (e.key === 'Escape') {
        if (this.app.inspector) this.app.inspector.hide();
        this.toggleHelp(false);
        if (this.app.scenario) this.app.scenario.close();
      }
    };

    window.addEventListener('keydown', this.keyHandler);
  }

  dispose() {
    window.removeEventListener('keydown', this.keyHandler);
    if (this.toolbarEl && this.toolbarEl.parentNode) {
      this.toolbarEl.parentNode.removeChild(this.toolbarEl);
    }
    if (this.helpModal && this.helpModal.parentNode) {
      this.helpModal.parentNode.removeChild(this.helpModal);
    }
  }
}
