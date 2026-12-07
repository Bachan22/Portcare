/**
 * scenario.js - 10-Parameter Scenario Builder & Sandbox Replay Engine
 * Discrete-event simulation analysis comparing Manual (FCFS) vs PortSync recommendation policy.
 * Sandbox mode: replays 60-minute timeline at x10 speed with zero database mutations.
 */

import { runScenario } from './scenarioEngine.js';
import { ScenarioReplay3D } from './scenarioReplay.js';

export class TwinScenario {
  constructor(twinApp) {
    this.app = twinApp;
    this.isSimulationMode = false;
    this.activePreset = null;
    this.activePolicy = 'portSync';
    this.simulationTimeline = [];
    this.simulationTimer = null;
    this.currentSimIndex = 0;
    this.replay = new ScenarioReplay3D(twinApp, this);

    this.params = {
      cranesDown: 0,
      extraShips: 0,
      arrivalInterval: 15,
      trucksAvailable: 8,
      driversOnShift: 8,
      berthsClosed: 0,
      craneProductivity: 1.0,
      fuelPriceChange: 0,
      highPriorityPct: 20,
      warehouseCapacityReduction: 0
    };

    this.presets = {
      'peak': { name: 'Peak arrivals', cranesDown: 0, extraShips: 8, arrivalInterval: 5, trucksAvailable: 8, driversOnShift: 8, berthsClosed: 0, craneProductivity: 1.0, fuelPriceChange: 0, highPriorityPct: 40, warehouseCapacityReduction: 0 },
      'breakdown': { name: 'Crane breakdown', cranesDown: 2, extraShips: 1, arrivalInterval: 15, trucksAvailable: 8, driversOnShift: 8, berthsClosed: 0, craneProductivity: 0.6, fuelPriceChange: 0, highPriorityPct: 20, warehouseCapacityReduction: 0 },
      'monsoon': { name: 'Monsoon delay', cranesDown: 1, extraShips: 2, arrivalInterval: 25, trucksAvailable: 6, driversOnShift: 6, berthsClosed: 1, craneProductivity: 0.5, fuelPriceChange: 10, highPriorityPct: 30, warehouseCapacityReduction: 15 },
      'driver': { name: 'Driver shortage', cranesDown: 0, extraShips: 0, arrivalInterval: 15, trucksAvailable: 4, driversOnShift: 4, berthsClosed: 0, craneProductivity: 1.0, fuelPriceChange: 0, highPriorityPct: 20, warehouseCapacityReduction: 0 },
      'fuel': { name: 'Fuel shortage', cranesDown: 0, extraShips: 0, arrivalInterval: 15, trucksAvailable: 5, driversOnShift: 8, berthsClosed: 0, craneProductivity: 1.0, fuelPriceChange: 50, highPriorityPct: 20, warehouseCapacityReduction: 0 },
      'berth': { name: 'Berth closure', cranesDown: 0, extraShips: 2, arrivalInterval: 12, trucksAvailable: 8, driversOnShift: 8, berthsClosed: 2, craneProductivity: 1.0, fuelPriceChange: 0, highPriorityPct: 20, warehouseCapacityReduction: 0 },
      'perfect': { name: 'Perfect day', cranesDown: 0, extraShips: 0, arrivalInterval: 20, trucksAvailable: 10, driversOnShift: 10, berthsClosed: 0, craneProductivity: 1.25, fuelPriceChange: -10, highPriorityPct: 20, warehouseCapacityReduction: 0 }
    };

    this.initModal();
    this.initSandboxBanner();
  }

  initSandboxBanner() {
    this.sandboxBanner = document.createElement('div');
    this.sandboxBanner.id = 'twin-sandbox-banner';
    this.sandboxBanner.style.cssText = `
      position: absolute; top: 12px; left: 50%; transform: translateX(-50%);
      z-index: 35; display: none; background: #ff6a1f; color: #fff;
      padding: 6px 16px; border-radius: 20px; font-family: 'JetBrains Mono', monospace;
      font-size: 12px; font-weight: 700; box-shadow: 0 4px 16px rgba(255,106,31,0.5);
      letter-spacing: 0.5px; align-items: center; gap: 10px;
    `;
    this.sandboxBanner.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:6px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> SIMULATION MODE (10x Speed) · Not Live Data</span>
      <button id="twin-exit-sandbox-btn" style="background:#fff;border:none;color:#ff6a1f;font-weight:700;padding:2px 8px;border-radius:12px;cursor:pointer;font-size:11px">Exit Simulation</button>
    `;
    this.app.container.appendChild(this.sandboxBanner);

    const exitBtn = this.sandboxBanner.querySelector('#twin-exit-sandbox-btn');
    if (exitBtn) {
      exitBtn.onclick = () => this.exitSandbox();
    }
  }

  initModal() {
    this.modalEl = document.createElement('div');
    this.modalEl.id = 'twin-scenario-modal';
    this.modalEl.style.cssText = `
      position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 50;
      background: rgba(4, 12, 20, 0.85); backdrop-filter: blur(8px);
      display: none; align-items: center; justify-content: center;
    `;

    this.modalEl.innerHTML = `
      <div style="background:var(--ink-navy,#081826);border:1px solid rgba(43,212,232,0.35);border-radius:10px;width:min(900px,94vw);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,0.8);color:#fff">
        <div style="padding:16px 20px;border-bottom:1px solid #1f364d;display:flex;justify-content:space-between;align-items:center">
          <div>
            <h2 style="margin:0;font-size:16px;font-weight:700;color:#2bd4e8">Port Operations Scenario Builder</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#8a99a8">Deterministic discrete-event 60-minute terminal simulation (Manual vs PortSync)</p>
          </div>
          <button id="twin-close-modal-btn" style="background:none;border:none;color:#8a99a8;cursor:pointer;display:inline-flex;align-items:center" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>

        <div style="padding:18px 20px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:18px">
          <!-- Presets bar -->
          <div>
            <label style="font-size:12px;color:#8a99a8;display:block;margin-bottom:8px">1-Click Operational Presets:</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap" id="twin-preset-btns"></div>
          </div>

          <!-- 10 Parameters Form -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;background:#0d2438;padding:14px;border-radius:8px;border:1px solid #1f364d">
            <label style="font-size:12px;color:#cbd5e1">
              Quay Cranes Out of Service: <b id="lbl-cranesDown" style="color:#2bd4e8">0</b>
              <input type="range" id="p-cranesDown" min="0" max="4" value="0" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Extra Ships Arriving: <b id="lbl-extraShips" style="color:#2bd4e8">0</b>
              <input type="range" id="p-extraShips" min="0" max="6" value="0" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Arrival Interval (min): <b id="lbl-arrivalInterval" style="color:#2bd4e8">15m</b>
              <input type="range" id="p-arrivalInterval" min="5" max="45" value="15" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Trucks Available: <b id="lbl-trucksAvailable" style="color:#2bd4e8">8</b>
              <input type="range" id="p-trucksAvailable" min="2" max="12" value="8" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Drivers on Shift: <b id="lbl-driversOnShift" style="color:#2bd4e8">8</b>
              <input type="range" id="p-driversOnShift" min="2" max="12" value="8" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Berths Closed: <b id="lbl-berthsClosed" style="color:#2bd4e8">0</b>
              <input type="range" id="p-berthsClosed" min="0" max="2" value="0" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Crane Productivity Factor: <b id="lbl-craneProductivity" style="color:#2bd4e8">1.0x</b>
              <input type="range" id="p-craneProductivity" min="0.4" max="1.5" step="0.1" value="1.0" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Fuel Price Change (%): <b id="lbl-fuelPriceChange" style="color:#2bd4e8">0%</b>
              <input type="range" id="p-fuelPriceChange" min="-30" max="60" step="10" value="0" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              High Priority Vessels (%): <b id="lbl-highPriorityPct" style="color:#2bd4e8">20%</b>
              <input type="range" id="p-highPriorityPct" min="0" max="60" step="5" value="20" style="width:100%">
            </label>
            <label style="font-size:12px;color:#cbd5e1">
              Warehouse Capacity Cut (%): <b id="lbl-warehouseCapacityReduction" style="color:#2bd4e8">0%</b>
              <input type="range" id="p-warehouseCapacityReduction" min="0" max="50" step="10" value="0" style="width:100%">
            </label>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button class="btn btn-primary" id="twin-run-sim-btn">Run Simulation</button>
          </div>

          <!-- Simulation Results Section -->
          <div id="twin-sim-results" style="display:none;flex-direction:column;gap:14px;background:#061421;padding:16px;border-radius:8px;border:1px solid #1f364d">
            <h3 style="margin:0;font-size:14px;color:#2bd4e8;font-weight:700">Simulation Results: Manual FCFS vs PortSync Optimization</h3>

            <!-- Metrics comparison table -->
            <div id="twin-metrics-table"></div>

            <!-- Queue Chart Canvas -->
            <div>
              <label style="font-size:12px;color:#8a99a8;display:block;margin-bottom:6px">Vessel Queue Over Time (Next 60 Minutes):</label>
              <canvas id="twin-queue-chart" width="800" height="160" style="width:100%;height:160px;background:#091a29;border-radius:6px"></canvas>
            </div>

            <!-- Plain English Explanation -->
            <p id="twin-sim-explanation" style="font-size:12.5px;color:#cbd5e1;line-height:1.5;margin:0;padding:10px;background:#0c253b;border-left:3px solid #2bd4e8;border-radius:4px"></p>

            <div style="display:flex;justify-content:flex-end;margin-top:6px">
              <button class="btn btn-primary" id="twin-play-sandbox-btn" style="background:#ff6a1f;border-color:#ff6a1f;display:inline-flex;align-items:center;gap:6px"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>Play Scenario in 3D Sandbox (x10)</span></button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.app.container.appendChild(this.modalEl);

    // Setup Presets Buttons
    const presetsWrap = this.modalEl.querySelector('#twin-preset-btns');
    Object.entries(this.presets).forEach(([key, p]) => {
      const btn = document.createElement('button');
      btn.className = 'btn btn-secondary sm';
      btn.style.fontSize = '11.5px';
      btn.textContent = p.name;
      btn.onclick = () => this.applyPreset(key);
      presetsWrap.appendChild(btn);
    });

    // Wire parameter sliders
    Object.keys(this.params).forEach(k => {
      const input = this.modalEl.querySelector(`#p-${k}`);
      const lbl = this.modalEl.querySelector(`#lbl-${k}`);
      if (input && lbl) {
        input.oninput = () => {
          this.params[k] = parseFloat(input.value);
          lbl.textContent = input.value + (k.includes('Pct') ? '%' : k.includes('Interval') ? 'm' : k.includes('Productivity') ? 'x' : '');
        };
      }
    });

    const closeBtn = this.modalEl.querySelector('#twin-close-modal-btn');
    if (closeBtn) closeBtn.onclick = () => this.close();

    const runBtn = this.modalEl.querySelector('#twin-run-sim-btn');
    if (runBtn) runBtn.onclick = () => this.runSimulation();

    const playBtn = this.modalEl.querySelector('#twin-play-sandbox-btn');
    if (playBtn) playBtn.onclick = () => this.enterSandbox();
  }

  applyPreset(key) {
    const p = this.presets[key];
    if (!p) return;
    this.activePreset = key;

    Object.keys(this.params).forEach(k => {
      if (p[k] !== undefined) {
        this.params[k] = p[k];
        const input = this.modalEl.querySelector(`#p-${k}`);
        const lbl = this.modalEl.querySelector(`#lbl-${k}`);
        if (input) input.value = p[k];
        if (lbl) lbl.textContent = p[k] + (k.includes('Pct') ? '%' : k.includes('Interval') ? 'm' : k.includes('Productivity') ? 'x' : '');
      }
    });

    this.runSimulation();
  }

  open() {
    this.modalEl.style.display = 'flex';
  }

  close() {
    this.modalEl.style.display = 'none';
  }

  getLiveSnapshot() {
    if (this.app && this.app.orchestrator && this.app.orchestrator.lastLiveSnapshot) {
      return this.app.orchestrator.lastLiveSnapshot;
    }
    if (this.app && this.app.lastSnapshot) return this.app.lastSnapshot;
    if (typeof window !== 'undefined' && window.D) {
      return {
        berths: window.D.berths || [],
        ships: window.D.ships || [],
        cranes: window.D.cranes || [],
        trucks: window.D.vehicles || [],
        drivers: window.D.drivers || [],
        warehouses: window.D.wh || [],
        containers: window.D.conts || []
      };
    }
    return null;
  }

  setPolicy(policy) {
    this.activePolicy = policy === 'manual' ? 'manual' : 'portSync';
    if (this.lastSimResult && this.lastSimResult.policyTimelines) {
      this.simulationTimeline = this.lastSimResult.policyTimelines[this.activePolicy] || this.lastSimResult.timeline;
    }
    if (this.replay && this.replay.active) {
      this.replay.setPolicy(this.activePolicy);
    }
  }

  async runSimulation() {
    const runBtn = this.modalEl.querySelector('#twin-run-sim-btn');
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = 'Simulating...';
    }

    try {
      const liveSnapshot = this.getLiveSnapshot();
      const result = runScenario({ ...this.params, preset: this.activePreset }, liveSnapshot);
      this.lastSimResult = result;
      this.simulationTimeline = result.policyTimelines[this.activePolicy] || result.timeline;
      this.renderResults(result);
      const presetLabel = (this.activePreset && this.presets[this.activePreset]?.name) || 'Custom Scenario';
      this.close();
      this.isSimulationMode = true;
      if (this.replay) {
        this.replay.enter(result, presetLabel, liveSnapshot);
      }
    } catch (e) {
      console.error('Simulation error:', e);
    } finally {
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.textContent = 'Run Simulation';
      }
    }
  }

  renderResults(result) {
    const resultsWrap = this.modalEl.querySelector('#twin-sim-results');
    resultsWrap.style.display = 'flex';

    const m = result.metrics;
    const tableEl = this.modalEl.querySelector('#twin-metrics-table');
    tableEl.innerHTML = `
      <table style="width:100%;font-size:12px;border-collapse:collapse;font-family:'JetBrains Mono',monospace">
        <thead>
          <tr style="border-bottom:1px solid #1f364d;color:#8a99a8;text-align:left">
            <th style="padding:6px">Operational Metric</th>
            <th style="padding:6px;color:#ff4d4f">Manual FCFS</th>
            <th style="padding:6px;color:#00e5a3">PortSync (Simulated)</th>
            <th style="padding:6px;color:#2bd4e8">Optimization Gain</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom:1px solid #142a3e">
            <td style="padding:6px">Average Turnaround</td>
            <td style="padding:6px">${m.turnaround.manual} min</td>
            <td style="padding:6px;font-weight:700;color:#00e5a3">${m.turnaround.portSync} min</td>
            <td style="padding:6px;color:#2bd4e8">-${Math.round(((m.turnaround.manual - m.turnaround.portSync)/m.turnaround.manual)*100)}% time</td>
          </tr>
          <tr style="border-bottom:1px solid #142a3e">
            <td style="padding:6px">Berth Window Success (5-7m)</td>
            <td style="padding:6px">${m.berthWindowSuccess.manual}%</td>
            <td style="padding:6px;font-weight:700;color:#00e5a3">${m.berthWindowSuccess.portSync}%</td>
            <td style="padding:6px;color:#2bd4e8">+${m.berthWindowSuccess.portSync - m.berthWindowSuccess.manual}% compliance</td>
          </tr>
          <tr style="border-bottom:1px solid #142a3e">
            <td style="padding:6px">Crane Idle Starvation</td>
            <td style="padding:6px">${m.craneIdlePct.manual}%</td>
            <td style="padding:6px;font-weight:700;color:#00e5a3">${m.craneIdlePct.portSync}%</td>
            <td style="padding:6px;color:#2bd4e8">-${m.craneIdlePct.manual - m.craneIdlePct.portSync}% downtime</td>
          </tr>
          <tr style="border-bottom:1px solid #142a3e">
            <td style="padding:6px">Tractor Fuel & CO2</td>
            <td style="padding:6px">${m.fuelUsedL.manual}L (${m.co2Tonnes.manual}t)</td>
            <td style="padding:6px;font-weight:700;color:#00e5a3">${m.fuelUsedL.portSync}L (${m.co2Tonnes.portSync}t)</td>
            <td style="padding:6px;color:#2bd4e8">-${m.fuelUsedL.manual - m.fuelUsedL.portSync}L saved</td>
          </tr>
          <tr>
            <td style="padding:6px">Operating Impact (Delay Cost)</td>
            <td style="padding:6px">₹${m.estimatedCostInr.manual.toLocaleString('en-IN')}</td>
            <td style="padding:6px;font-weight:700;color:#00e5a3">₹${m.estimatedCostInr.portSync.toLocaleString('en-IN')}</td>
            <td style="padding:6px;color:#2bd4e8">₹${(m.estimatedCostInr.manual - m.estimatedCostInr.portSync).toLocaleString('en-IN')} savings</td>
          </tr>
        </tbody>
      </table>
    `;

    // Render Canvas Queue Chart
    this.renderQueueChart(result.queueOverTime);

    // Plain English summary from structured explanation
    const expEl = this.modalEl.querySelector('#twin-sim-explanation');
    if (expEl) {
      if (typeof result.explanation === 'string') {
        expEl.textContent = result.explanation;
      } else if (result.explanation && Array.isArray(result.explanation.steps)) {
        expEl.textContent = result.explanation.steps.map(s => `${s.title}: ${s.detail}`).join(' ');
      }
    }
  }

  renderQueueChart(queueData) {
    const cv = this.modalEl.querySelector('#twin-queue-chart');
    if (!cv || !queueData || !queueData.length) return;

    const ctx = cv.getContext('2d');
    const w = cv.width;
    const h = cv.height;

    ctx.clearRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = '#16334a';
    ctx.lineWidth = 1;
    for (let y = 20; y < h - 20; y += 30) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(w - 20, y);
      ctx.stroke();
    }

    // Legend
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ff4d4f';
    ctx.fillText('■ Manual FCFS Queue', 50, 16);
    ctx.fillStyle = '#00e5a3';
    ctx.fillText('■ PortSync Queue', 210, 16);

    const maxQ = Math.max(8, ...queueData.map(d => Math.max(d.manual, d.portSync)));
    const stepX = (w - 70) / (queueData.length - 1);

    // Draw Manual Queue Line (Red)
    ctx.strokeStyle = '#ff4d4f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    queueData.forEach((d, i) => {
      const x = 50 + i * stepX;
      const y = (h - 30) - (d.manual / maxQ) * (h - 60);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Draw PortSync Queue Line (Green)
    ctx.strokeStyle = '#00e5a3';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    queueData.forEach((d, i) => {
      const x = 50 + i * stepX;
      const y = (h - 30) - (d.portSync / maxQ) * (h - 60);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  enterSandbox() {
    if (!this.lastSimResult) {
      this.runSimulation();
      return;
    }
    this.close();
    this.isSimulationMode = true;
    const presetLabel = (this.activePreset && this.presets[this.activePreset]?.name) || 'Custom Scenario';
    if (this.replay && !this.replay.active) {
      this.replay.enter(this.lastSimResult, presetLabel, this.getLiveSnapshot());
    }
  }

  exitSandbox() {
    this.isSimulationMode = false;
    if (this.replay) this.replay.exit(true);
    if (this.sandboxBanner) this.sandboxBanner.style.display = 'none';
    if (this.app && this.app.container) this.app.container.style.boxShadow = 'none';
  }

  dispose() {
    if (this.replay) this.replay.dispose();
    if (this.modalEl && this.modalEl.parentNode) {
      this.modalEl.parentNode.removeChild(this.modalEl);
    }
    if (this.sandboxBanner && this.sandboxBanner.parentNode) {
      this.sandboxBanner.parentNode.removeChild(this.sandboxBanner);
    }
  }
}
