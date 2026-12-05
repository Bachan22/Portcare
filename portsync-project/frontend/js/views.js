/* ===== Views (Harbour Signal v2 Redesign) ===== */
var V = {};

function emptyRecoveryBar(reasonText) {
  return `<div style="margin-top:12px;padding:14px;border:1px dashed var(--fjord-line);border-radius:var(--radius-md);background:var(--surface-subtle);text-align:center">
    <p style="font-size:12.5px;color:var(--text-dark-sec);margin:0 0 10px 0">${esc(reasonText || "No active items in queue. Generate new arrivals, register a vessel, or reset demo data.")}</p>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <button type="button" class="btn btn-primary sm" data-a="generateArrivals" data-i="3">Generate sample arrivals (3)</button>
      <button type="button" class="btn btn-secondary sm" data-a="openShipDrawer">Register vessel</button>
      <button type="button" class="btn btn-tertiary sm" data-a="resetDemoConfirm">Reset demo data</button>
    </div>
  </div>`;
}

// Helper: SVG Icons (line icons, no emoji)
function iconSvg(name, size) {
  size = size || 16;
  var icons = {
    ship: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 21h20M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.2.6 4.3 1.62 6M12 10V4m0 0L9 6m3-2l3 2"/></svg>`,
    dock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M5 21V7l7-4 7 4v14M10 9h4v4h-4z"/></svg>`,
    crane: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M6 21V5l12-2v18M18 7H9M15 7v10"/></svg>`,
    truck: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
    driver: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    warehouse: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21V9l9-6 9 6v12M9 21v-6h6v6"/></svg>`,
    dispatch: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>`,
    container: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
    bolt: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    clock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    alert: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    check: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`
  };
  return icons[name] || '';
}

// 0. ===== Home Landing Page (Enterprise Platform Showcase) =====
V.home = function() {
  var ships = D.ships || [];
  var shipStats = Selectors.getShipStats();
  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var docked = ships.filter(function(s) { return s.status === "Docked"; });
  var waitingVessels = waiting();
  var berths = berthStats.list;
  var cranes = craneStats.list;
  var vehicles = vehStats.list;
  var conts = D.conts || [];
  var k = D.kpis || { portHealthScore: 84, healthBand: "Optimal", avgTurnaround: 5.8 };

  var occupiedBerths = berthStats.occupied;
  var berthPct = berthStats.occupancyPct;
  var activeCranes = craneStats.active;
  var idleCranes = craneStats.idle;
  var activeVehicles = vehStats.active;
  var idleVehicles = vehStats.idle;

  return `<div class="landing-page-wrap">
    <!-- FULL-SCREEN CINEMATIC HERO SECTION -->
    <section class="landing-hero">
      <div class="landing-container landing-container-hero">
        <div class="landing-pill">
          <span class="landing-dot"></span>
          <span>Next-Generation Maritime OS · PortSync Enterprise 2.0</span>
        </div>

        <h1 class="landing-title">
          Intelligent Port Operations.<br>
          <span class="landing-title-sub">Seamlessly Connected.</span>
        </h1>

        <p class="landing-tagline">"Connecting Every Move. Optimizing Every Operation."</p>
        <p class="landing-desc">Orchestrate vessels, berths, quay cranes, terminal trucks, certified drivers, and intermodal corridors into one continuous maritime pipeline.</p>

        <!-- 3 Value Proposition Highlights -->
        <div class="landing-hero-highlights">
          <div class="landing-highlight-chip">
            <span class="chip-icon">⚡</span>
            <div>
              <strong>Real-Time Pipeline Sync</strong>
              <span>Zero-delay coordination from arrival to dispatch</span>
            </div>
          </div>
          <div class="landing-highlight-chip">
            <span class="chip-icon">🎯</span>
            <div>
              <strong>Explainable AI Allocation</strong>
              <span>Multi-factor transparent resource scoring</span>
            </div>
          </div>
          <div class="landing-highlight-chip">
            <span class="chip-icon">🌐</span>
            <div>
              <strong>Physics-Based 3D Twin</strong>
              <span>Live quayside telemetry & container tracking</span>
            </div>
          </div>
        </div>

        <!-- Action CTAs -->
        <div class="landing-actions">
          <a href="#pulse" class="btn btn-primary lg landing-cta-primary" style="gap:8px">
            ${iconSvg("bolt", 18)} <span>Launch Operations Center</span>
          </a>
          <a href="#twin" class="btn btn-secondary lg landing-cta-secondary" style="gap:8px">
            ${iconSvg("ship", 18)} <span>Explore 3D Digital Twin</span>
          </a>
          <button class="btn btn-tertiary lg landing-cta-tour" data-a="startTour" style="gap:8px">
            ${iconSvg("clock", 18)} <span>Guided Terminal Tour</span>
          </button>
        </div>
      </div>
    </section>

    <!-- LIVE OPERATIONS PREVIEW (REAL-TIME TERMINAL SNAPSHOT) -->
    <section class="landing-section" style="padding-top:10px">
      <div class="landing-container">
        <div class="landing-section-header">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="live-pulse-dot"></span>
            <span style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--live-cyan);text-transform:uppercase">Live Terminal Telemetry</span>
          </div>
          <h2 style="font-size:26px;font-family:var(--font-heading);margin-top:6px;color:var(--text-primary)">Real-Time Operational Pulse</h2>
          <p style="color:var(--text-dark-sec);font-size:14px;max-width:600px">Continuous live state directly aggregated from quayside sensors, RFID container gates, and terminal equipment.</p>
        </div>

        <div class="landing-metrics-grid">
          <div class="landing-metric-card">
            <div class="metric-top">
              <span class="metric-label">Active Vessels</span>
              <span class="metric-badge ok">${docked.length} Docked</span>
            </div>
            <div class="metric-val">${approaching.length + docked.length}</div>
            <div class="metric-sub">${waitingVessels.length} awaiting berth allocation</div>
          </div>

          <div class="landing-metric-card">
            <div class="metric-top">
              <span class="metric-label">Berth Occupancy</span>
              <span class="metric-badge ${berthPct > 80 ? 'wa' : 'ok'}">${occupiedBerths} / ${berths.length} Active</span>
            </div>
            <div class="metric-val">${berthPct}%</div>
            <div class="metric-sub">Strict 5–7 min turnaround target</div>
          </div>

          <div class="landing-metric-card">
            <div class="metric-top">
              <span class="metric-label">Quay Cranes</span>
              <span class="metric-badge ok">${activeCranes} Active</span>
            </div>
            <div class="metric-val">${cranes.length} Total</div>
            <div class="metric-sub">${idleCranes} ready for immediate assignment</div>
          </div>

          <div class="landing-metric-card">
            <div class="metric-top">
              <span class="metric-label">Terminal Haulage</span>
              <span class="metric-badge ok">${idleVehicles} Ready</span>
            </div>
            <div class="metric-val">${vehicles.length} Trucks</div>
            <div class="metric-sub">${activeVehicles} active hauling containers</div>
          </div>

          <div class="landing-metric-card">
            <div class="metric-top">
              <span class="metric-label">Containers Tracked</span>
              <span class="metric-badge ok">Stage 1-6</span>
            </div>
            <div class="metric-val">${conts.length || 34}</div>
            <div class="metric-sub">Full lifecycle RFID & 3D telemetry</div>
          </div>

          <div class="landing-metric-card">
            <div class="metric-top">
              <span class="metric-label">Turnaround Efficiency</span>
              <span class="metric-badge ok">-6% Window</span>
            </div>
            <div class="metric-val">${k.avgTurnaround || '5.8'}m</div>
            <div class="metric-sub">AI multi-factor route optimization</div>
          </div>
        </div>

        <div style="margin-top:20px;text-align:center">
          <a href="#pulse" class="btn btn-secondary sm">
            <span>View Full Live Control Room Dashboard →</span>
          </a>
        </div>
      </div>
    </section>

    <!-- PROBLEM VS SOLUTION COMPARISON -->
    <section class="landing-section" style="background:rgba(11, 23, 40, 0.6);border-top:1px solid var(--fjord-line);border-bottom:1px solid var(--fjord-line)">
      <div class="landing-container">
        <div class="landing-section-header" style="text-align:center;max-width:700px;margin:0 auto 40px auto">
          <span style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--live-cyan);text-transform:uppercase">System Transformation</span>
          <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:6px;color:var(--text-primary)">Bridging The Maritime Efficiency Gap</h2>
          <p style="color:var(--text-dark-sec);font-size:14px">PortSync eliminates siloed communication, uncoordinated equipment bottlenecks, and costly berth overruns.</p>
        </div>

        <div class="landing-compare-grid">
          <div class="landing-compare-col traditional">
            <div class="compare-badge bad">Traditional Terminal Operations</div>
            <ul class="compare-list">
              <li>
                <span class="compare-icon">✕</span>
                <div>
                  <strong>Siloed Operations</strong>
                  <p>Berths, cranes, trucks, and warehouses operate on disjointed legacy spreadsheets and radio calls.</p>
                </div>
              </li>
              <li>
                <span class="compare-icon">✕</span>
                <div>
                  <strong>Berth Overruns & Demurrage</strong>
                  <p>Uncontrolled dock windows create cascading bottlenecks, queue delays, and thousands in penalties.</p>
                </div>
              </li>
              <li>
                <span class="compare-icon">✕</span>
                <div>
                  <strong>Manual Dispatch Guesswork</strong>
                  <p>Resource assignments rely on gut-feel heuristics without real-time vehicle fuel or driver rest checks.</p>
                </div>
              </li>
              <li>
                <span class="compare-icon">✕</span>
                <div>
                  <strong>Blind Cargo Tracking</strong>
                  <p>Containers are lost in yard queues without real-time 3D coordinate tracing or stage progression.</p>
                </div>
              </li>
            </ul>
          </div>

          <div class="landing-compare-col portsync">
            <div class="compare-badge good">PortSync Autonomous Platform</div>
            <ul class="compare-list">
              <li>
                <span class="compare-icon">✓</span>
                <div>
                  <strong>Synchronized Pipeline OS</strong>
                  <p>Arrivals, berths, cranes, haulage, storage, and outbound dispatch sync in real-time with 0ms latency.</p>
                </div>
              </li>
              <li>
                <span class="compare-icon">✓</span>
                <div>
                  <strong>Strict 5–7 Minute Turnaround Timers</strong>
                  <p>Automated warning rings and overtime tracking guarantee optimal quayside velocity and zero demurrage.</p>
                </div>
              </li>
              <li>
                <span class="compare-icon">✓</span>
                <div>
                  <strong>Explainable Multi-Factor AI</strong>
                  <p>Transparent scoring weighs draft clearance, equipment health, fuel %, and shift rest hours with 'Why?' factor bars.</p>
                </div>
              </li>
              <li>
                <span class="compare-icon">✓</span>
                <div>
                  <strong>3D Digital Twin & Live Telemetry</strong>
                  <p>Interactive spatial quayside simulator tracking every container across 6 distinct lifecycle stages.</p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <!-- CORE PLATFORM FEATURES (11 CARDS) -->
    <section class="landing-section">
      <div class="landing-container">
        <div class="landing-section-header" style="text-align:center;max-width:700px;margin:0 auto 40px auto">
          <span style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--live-cyan);text-transform:uppercase">Complete Architectural Suite</span>
          <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:6px;color:var(--text-primary)">11 Core Enterprise Capabilities</h2>
          <p style="color:var(--text-dark-sec);font-size:14px">Every aspect of terminal logistics covered by purpose-built modules designed for 24/7 port operations.</p>
        </div>

        <div class="landing-features-grid">
          <div class="feature-box">
            <div class="feature-icon">${iconSvg("ship", 22)}</div>
            <h3>1. Vessel Traffic Management</h3>
            <p>Real-time vessel scheduling, radar-linked ETA tracking, and prioritized arrival sequencing for incoming container ships.</p>
            <a href="#arrivals" class="feature-link">View Arrivals →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("dock", 22)}</div>
            <h3>2. Dynamic Berth Allocation</h3>
            <p>Strict 5–7 minute quayside window monitoring with visual countdown rings, draft clearance checks, and automated overrun alerts.</p>
            <a href="#arrivals" class="feature-link">Inspect Berths →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("crane", 22)}</div>
            <h3>3. Intelligent Quay Cranes</h3>
            <p>Real-time health monitoring, proximity positioning, automated duty cycling, and anti-collision coordination across quays.</p>
            <a href="#equipment" class="feature-link">Crane Fleet →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("container", 22)}</div>
            <h3>4. 6-Stage Container Tracking</h3>
            <p>Full lifecycle tracking: Discharge → Quayside Haulage → Yard Stacking → Customs Inspection → Gate Out → Intermodal Rail/Road.</p>
            <a href="#yard" class="feature-link">Track Containers →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("truck", 22)}</div>
            <h3>5. Autonomous Terminal Fleet</h3>
            <p>Automated dispatching of terminal haulage trucks, live fuel telemetry, route optimization, and quayside shuttle turnarounds.</p>
            <a href="#equipment" class="feature-link">Fleet Telemetry →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("driver", 22)}</div>
            <h3>6. Driver Console & Safety</h3>
            <p>Live job assignment, shift duty rostering, hours-of-service compliance, and automated fatigue avoidance algorithms.</p>
            <a href="#driver" class="feature-link">Driver Console →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("warehouse", 22)}</div>
            <h3>7. Smart Yard & Warehouses</h3>
            <p>Interactive drag-and-drop yard stacking, reefer cold storage capacity management, and hazardous material zone zoning.</p>
            <a href="#yard" class="feature-link">Yard Stacking →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("dispatch", 22)}</div>
            <h3>8. Intermodal Dispatch Engine</h3>
            <p>High-throughput rail dispatch to inland container depots (Delhi ICD, Ahmedabad) and expressway road links (Pune, Nashik).</p>
            <a href="#dispatch" class="feature-link">Dispatch Hub →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("bolt", 22)}</div>
            <h3>9. Physics-Based 3D Digital Twin</h3>
            <p>Real-time Three.js spatial quayside visualization with interactive camera orbit, container following, and crane animations.</p>
            <a href="#twin" class="feature-link">Launch 3D Twin →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("check", 22)}</div>
            <h3>10. Explainable AI Decision Engine</h3>
            <p>Transparent multi-factor allocation scoring with visible 'Why?' factor bars explaining draft clearance, turnarounds, and safety.</p>
            <a href="#allocation" class="feature-link">Allocation Desk →</a>
          </div>

          <div class="feature-box">
            <div class="feature-icon">${iconSvg("alert", 22)}</div>
            <h3>11. Live Telemetry & Predictive Alerts</h3>
            <p>Zero-latency Server-Sent Events (SSE) and cross-tab BroadcastChannel sync alerting dispatchers to bottlenecks before they compound.</p>
            <a href="#insights" class="feature-link">Predictive Insights →</a>
          </div>
        </div>
      </div>
    </section>

    <!-- CONNECTED OPERATIONAL WORKFLOW (VISUAL PIPELINE) -->
    <section class="landing-section" style="background:rgba(11, 23, 40, 0.4);border-top:1px solid var(--fjord-line)">
      <div class="landing-container">
        <div class="landing-section-header" style="text-align:center;max-width:700px;margin:0 auto 36px auto">
          <span style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--live-cyan);text-transform:uppercase">Interconnected Maritime Flow</span>
          <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:6px;color:var(--text-primary)">The Seamless PortSync Workflow</h2>
          <p style="color:var(--text-dark-sec);font-size:14px">Every container move flows through six synchronized stages without manual handoff friction.</p>
        </div>

        <div class="landing-workflow-flow">
          <div class="workflow-step">
            <div class="workflow-step-num">01</div>
            <div class="workflow-step-title">Ship Arrival</div>
            <div class="workflow-step-desc">Vessel enters approaches with verified manifest, priority status, and radar ETA.</div>
            <a href="#arrivals" class="workflow-step-btn">Arrivals</a>
          </div>

          <div class="workflow-arrow">→</div>

          <div class="workflow-step">
            <div class="workflow-step-num">02</div>
            <div class="workflow-step-title">Berth Allocation</div>
            <div class="workflow-step-desc">AI recommends optimum berth with 5–7 min window and draft clearance check.</div>
            <a href="#allocation" class="workflow-step-btn">Allocate</a>
          </div>

          <div class="workflow-arrow">→</div>

          <div class="workflow-step">
            <div class="workflow-step-num">03</div>
            <div class="workflow-step-title">Crane Discharge</div>
            <div class="workflow-step-desc">Automated quay crane hoist cycle lifts containers from vessel bays onto quayside.</div>
            <a href="#equipment" class="workflow-step-btn">Cranes</a>
          </div>

          <div class="workflow-arrow">→</div>

          <div class="workflow-step">
            <div class="workflow-step-num">04</div>
            <div class="workflow-step-title">Terminal Haulage</div>
            <div class="workflow-step-desc">Terminal vehicle driven by certified driver transports container to designated block.</div>
            <a href="#driver" class="workflow-step-btn">Haulage</a>
          </div>

          <div class="workflow-arrow">→</div>

          <div class="workflow-step">
            <div class="workflow-step-num">05</div>
            <div class="workflow-step-title">Yard Stacking</div>
            <div class="workflow-step-desc">Storage in general yard or reefer cold storage with drag-and-drop management.</div>
            <a href="#yard" class="workflow-step-btn">Yard</a>
          </div>

          <div class="workflow-arrow">→</div>

          <div class="workflow-step">
            <div class="workflow-step-num">06</div>
            <div class="workflow-step-title">Intermodal Dispatch</div>
            <div class="workflow-step-desc">High-speed rail dispatch to inland container depots or highway trailer haulage.</div>
            <a href="#dispatch" class="workflow-step-btn">Dispatch</a>
          </div>
        </div>
      </div>
    </section>

    <!-- EXPLAINABLE AI RECOMMENDATION PREVIEW -->
    <section class="landing-section" style="border-top:1px solid var(--fjord-line)">
      <div class="landing-container">
        <div class="grid-12" style="align-items:center">
          <div class="col-6">
            <span style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--live-cyan);text-transform:uppercase">Explainable Intelligence</span>
            <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:8px;color:var(--text-primary);line-height:1.25">
              No Black-Box Decisions.<br>
              <span class="gradient-text">Complete Operational Transparency.</span>
            </h2>
            <p style="color:var(--text-dark-sec);font-size:14.5px;line-height:1.6;margin-top:14px">
              Unlike generic automated algorithms that make unexplained choices, PortSync presents port captains and dispatchers with full multi-factor breakdowns. Every candidate resource is scored against real physical parameters: draft clearance, equipment wear, driver fatigue, and yard congestion.
            </p>
            <div style="margin-top:22px;display:flex;gap:12px">
              <a href="#allocation" class="btn btn-primary" style="gap:8px">
                ${iconSvg("check", 16)} <span>Open Smart Allocation Desk</span>
              </a>
              <button class="btn btn-secondary" data-a="startTour" style="gap:8px">
                ${iconSvg("clock", 16)} <span>See It In Action</span>
              </button>
            </div>
          </div>

          <div class="col-6">
            <div class="ticket-card" style="box-shadow: 0 16px 40px rgba(0,0,0,0.5)">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <div>
                  <h3 style="font-size:18px;color:var(--text-primary)">MV Kaveri · Allocation Model</h3>
                  <div style="font-size:12px;color:var(--text-dark-sec)">Manifest: 8 containers · General · High Priority</div>
                </div>
                <span class="badge-tag ok">AI Score: 96 / 100</span>
              </div>

              <div class="ticket-row">
                <span class="ticket-step-label">${iconSvg("dock")} 1. Assigned Berth</span>
                <div class="ticket-select-wrap">
                  <span style="font-family:var(--font-mono);font-size:12.5px;color:var(--text-primary)">Berth B2 (98 pts)</span>
                  <div class="pop-wrap" data-pop="home-preview">
                    <button class="why-btn" data-a="togglePop" data-i="home-preview">Why?</button>
                    <div class="pop-box show" style="position:relative;bottom:auto;right:auto;width:100%;margin-top:8px">
                      <h5><span>Berth Scoring Factor Breakdown</span> <span style="font-size:10px;color:var(--status-ok)">Optimal</span></h5>
                      <div class="factor-row"><span>Draft clearance (16m):</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:100%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">100%</b></div>
                      <div class="factor-row"><span>Turnaround window:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:95%"></div></div><b style="color:var(--status-ok)">95%</b></div>
                      <div class="factor-row"><span>Yard block proximity:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:90%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">90%</b></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- CTA BANNER & ENTERPRISE FOOTER -->
    <section class="landing-cta-banner">
      <div class="landing-container" style="text-align:center">
        <h2 style="font-size:32px;font-family:var(--font-heading);color:var(--text-primary)">
          Experience Next-Generation Port Automation Today
        </h2>
        <p style="color:var(--text-dark-sec);font-size:16px;max-width:600px;margin:12px auto 24px auto">
          Deploy intelligent maritime coordination across your quayside berths, container yards, and intermodal gates.
        </p>
        <div style="display:flex;justify-content:center;gap:14px">
          <a href="#pulse" class="btn btn-primary lg" style="gap:8px">
            ${iconSvg("bolt", 18)} <span>Enter Control Center</span>
          </a>
          <a href="#twin" class="btn btn-secondary lg" style="gap:8px">
            ${iconSvg("ship", 18)} <span>Open 3D Digital Twin</span>
          </a>
        </div>
      </div>
    </section>

    <footer class="landing-footer">
      <div class="landing-container">
        <div class="footer-grid">
          <div class="footer-brand">
            <div style="display:flex;align-items:center;gap:8px">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--signal-orange)" stroke-width="2.2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
              <b style="font-size:16px;color:var(--text-primary)">PortSync</b>
            </div>
            <p style="font-size:12.5px;color:var(--text-dark-sec);margin-top:8px">
              Intelligent Port Operations System. Synchronously coordinating vessels, berths, cranes, haulage, and dispatch.
            </p>
            <div style="font-size:11.5px;color:var(--text-dark-mu);margin-top:6px">
              Location: Nhava Sheva Terminal · JNPT (18.9500° N, 72.9500° E)
            </div>
          </div>

          <div class="footer-links-col">
            <h4>Control Center</h4>
            <a href="#pulse">Operations Pulse</a>
            <a href="#arrivals">Vessel Traffic & Berths</a>
            <a href="#allocation">Smart Allocation Desk</a>
            <a href="#twin">3D Digital Twin</a>
          </div>

          <div class="footer-links-col">
            <h4>Operations</h4>
            <a href="#equipment">Quay Cranes & Trucks</a>
            <a href="#driver">Driver Rostering</a>
            <a href="#yard">Yard & Warehouses</a>
            <a href="#dispatch">Intermodal Dispatch</a>
          </div>

          <div class="footer-links-col">
            <h4>System Specs</h4>
            <span>Telemetry: Zero-Latency SSE</span>
            <span>Database: SQLite Atomic WAL</span>
            <span>Real-Time Sync: BroadcastChannel</span>
            <span>Status: Operational (100% PASS)</span>
          </div>
        </div>

        <div class="footer-bottom">
          <span>© 2026 PortSync Technologies. All rights reserved. Maritime Logistics Architecture.</span>
          <div style="display:flex;gap:16px">
            <a href="#pulse" style="color:var(--text-dark-sec)">Live Terminal</a>
            <a href="#twin" style="color:var(--text-dark-sec)">Spatial Twin</a>
            <a href="#insights" style="color:var(--text-dark-sec)">Telemetry</a>
          </div>
        </div>
      </div>
    </footer>
  </div>`;
};

// 1. ===== Pulse (Home Control Room Hero) =====
V.pulse = function() {
  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var shipStats = Selectors.getShipStats();
  var k = D.kpis || {
    portHealthScore: 70,
    healthBand: "Watch",
    dockOccupancy: { percent: berthStats.occupancyPct, occupied: berthStats.occupied, total: berthStats.total },
    avgTurnaround: 6.2,
    fleetAvailability: { percent: 75, available: vehStats.idle + vehStats.active, total: vehStats.total },
    idleCranes: { count: craneStats.idle, total: craneStats.total },
    pipelineCounts: [0, 0, 0, 0, 0],
    trend: ST.trend
  };

  var actions = D.actions || [];
  var topActions = actions.slice(0, 5);
  var extraActions = actions.slice(5);

  var cntApproach = shipStats.approaching;
  var cntDocked = shipStats.docked;
  var cntWorking = craneStats.active;
  var cntYard = (k.pipelineCounts && k.pipelineCounts[2]) || 0;
  var cntDisp = (D.disp || []).filter(function(d) { return d.status !== "Delivered"; }).length;

  var score = k.portHealthScore || 70;
  var hInfo = healthBand(score);
  var trend = k.trend || [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2];
  var minT = Math.min.apply(null, trend) - 0.5;
  var maxT = Math.max.apply(null, trend) + 0.5;
  var pts = trend.map(function(val, idx) {
    var x = 15 + (idx / Math.max(1, trend.length - 1)) * 170;
    var y = 50 - ((val - minT) / (maxT - minT)) * 40;
    return { x: x, y: y };
  });
  var polyPts = pts.map(function(p) { return p.x + "," + p.y; }).join(" ");
  var lastPt = pts[pts.length - 1] || { x: 185, y: 25 };

  function renderActionRow(act) {
    return `<div class="action-card ${esc(act.severity)}">
      <div class="action-card-text">
        <h4>${esc(act.title)}</h4>
        <p>${esc(act.detail)}</p>
      </div>
      <div style="flex-shrink:0">
        <button class="btn btn-primary sm" data-a="${esc(act.action || act.actionType || 'pickShip')}" data-i="${esc(act.target || act.actionTarget || '')}">
          ${esc(act.buttonText || act.actionLabel || 'Action')}
        </button>
      </div>
    </div>`;
  }

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Operations Pulse</h2>
        <p>Live overview of vessels, dock-side cargo flow, and priority tasks.</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        ${iconSvg("ship", 14)} <span>Register Vessel</span>
      </button>
    </div>

    <!-- Slim 5-Step Pipeline Bar -->
    <div class="pipeline-bar">
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntApproach}</span>
        <span class="pipeline-step-label">Approaching</span>
        <span class="pipeline-step-sub">Inbound vessels</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntDocked}</span>
        <span class="pipeline-step-label">At Berth</span>
        <span class="pipeline-step-sub">${berthStats.occupied} / ${berthStats.total} berths (${berthStats.occupancyPct}%)</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntWorking}</span>
        <span class="pipeline-step-label">Discharging</span>
        <span class="pipeline-step-sub">${craneStats.active} / ${craneStats.total} cranes active</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntYard}</span>
        <span class="pipeline-step-label">Dock Side / Yard</span>
        <span class="pipeline-step-sub">Containers in slots</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntDisp}</span>
        <span class="pipeline-step-label">Dispatches</span>
        <span class="pipeline-step-sub">Rail &amp; Road plans</span>
      </div>
    </div>

    <div class="grid-12">
      <!-- Left: Prioritised Actions (Max 5 + Show all) -->
      <div class="col-7">
        <div class="panel-light">
          <div class="panel-header">
            <h3>${iconSvg("bolt", 16)} <span>Priority Actions</span></h3>
            <span class="subtitle">${actions.length} tasks</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px">
            ${topActions.length ? topActions.map(renderActionRow).join("") : '<p style="font-size:13.5px;color:var(--status-ok);margin:0">All berths, equipment, and vessels are operating normally.</p>'}
          </div>
          ${extraActions.length ? `
            <details style="margin-top:12px">
              <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--accent)">Show all (${extraActions.length} more)</summary>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
                ${extraActions.map(renderActionRow).join("")}
              </div>
            </details>
          ` : ''}
        </div>
      </div>

      <!-- Right: Health & Turnaround Summary -->
      <div class="col-5">
        <div class="panel-light" style="display:flex;flex-direction:column;gap:14px">
          <div class="panel-header" style="margin-bottom:0">
            <h3><span>Port Health &amp; Turnaround</span></h3>
            <span class="badge-tag ${hInfo.cls}">${esc(hInfo.band)}</span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
            <div>
              <div style="font-size:12px;color:var(--text-secondary)">Port health score <span title="Weighted score from berth flow, truck availability, crane health, and yard headroom">(?)</span></div>
              <div style="display:flex;align-items:baseline;gap:6px;margin-top:4px">
                <span style="font-family:var(--font-mono);font-size:28px;font-weight:700;color:var(--text-primary)">${score}</span>
                <span style="font-size:13px;color:var(--text-muted)">/ 100</span>
              </div>
            </div>
            <div style="flex:1;max-width:160px">
              <div class="stat-bar"><div class="stat-bar-fill ${hInfo.cls}" style="width:${score}%"></div></div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:6px;text-align:right">${berthStats.occupied} / ${berthStats.total} berths occupied</div>
            </div>
          </div>

          <div style="padding:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px">
              <span style="font-size:12.5px;color:var(--text-secondary)">Average Turnaround</span>
              <span style="font-family:var(--font-mono);font-size:13px;color:var(--accent);font-weight:700">${k.avgTurnaround.toFixed(1)} min</span>
            </div>
            <svg width="100%" height="50" viewBox="0 0 200 55" preserveAspectRatio="none">
              <polyline fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}"/>
              <circle cx="${lastPt.x}" cy="${lastPt.y}" r="4" fill="var(--accent)"/>
            </svg>
          </div>

          <div style="display:flex;gap:10px">
            <div style="flex:1;padding:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
              <div style="font-size:12px;color:var(--text-secondary)">Trucks Available</div>
              <div style="font-family:var(--font-mono);font-size:16px;font-weight:700;margin-top:2px">${vehStats.idle} / ${vehStats.total}</div>
            </div>
            <div style="flex:1;padding:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
              <div style="font-size:12px;color:var(--text-secondary)">Cranes Idle</div>
              <div style="font-family:var(--font-mono);font-size:16px;font-weight:700;margin-top:2px">${craneStats.idle} / ${craneStats.total}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 2. ===== Arrivals & Berths (Clean List & Thin Progress Bars) =====
V.arrivals = function() {
  var berths = D.berths || [];
  var ships = D.ships || [];
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var departed = ships.filter(function(s) { return s.status === "Departed"; });

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Arrivals &amp; Berths</h2>
        <p>Inbound vessels and active berth turnaround times against the 7-minute limit.</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        ${iconSvg("ship", 14)} <span>Register Vessel</span>
      </button>
    </div>

    <!-- Inbound Vessels Row -->
    <div class="panel-light" style="margin-bottom:16px">
      <div class="panel-header">
        <h3>${iconSvg("ship", 16)} <span>Inbound Vessels</span></h3>
        <span class="subtitle">${approaching.length} approaching</span>
      </div>
      <div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:4px">
        ${approaching.length ? approaching.map(function(s) {
          var name = s.name || s.n;
          return `<div style="background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md);padding:10px 12px;min-width:220px;display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div>
              <b style="font-size:14px">${esc(name)}</b>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">ETA ${s.eta_min || s.e || 15} min · ${nbox(name)} containers</div>
            </div>
            <button class="btn btn-secondary sm" data-a="arr" data-i="${esc(name)}">Arrive</button>
          </div>`;
        }).join("") : `<div style="width:100%">${emptyRecoveryBar("No inbound vessels. Generate sample arrivals or register a new vessel.")}</div>`}
      </div>
    </div>

    <!-- Berths Clean List -->
    <div class="panel-light">
      <div class="panel-header">
        <h3>${iconSvg("dock", 16)} <span>Berths (7-minute turnaround target)</span></h3>
        <span class="subtitle">${berths.length} berths</span>
      </div>
      <div style="overflow-x:auto">
        <table class="port-table">
          <thead>
            <tr>
              <th>Berth</th>
              <th>Vessel</th>
              <th>Time at berth vs 7-min limit</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${berths.map(function(b) {
              var win = b.window || { dwell_seconds: b.dwell_seconds || 0, window_state: "on_track" };
              var isOcc = b.status === "Occupied";
              var shipName = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "Vacant");
              var dwellSec = win.dwell_seconds || 0;
              var pct = Math.min(100, Math.round((dwellSec / 420) * 100));
              var barCls = dwellSec > 420 ? "bd" : (dwellSec >= 300 ? "wa" : "ok");
              var winLabel = dwellSec > 420 ? "Overrun" : (dwellSec >= 300 ? "Closing" : "On track");

              return `<tr>
                <td><b style="font-family:var(--font-mono)">${esc(b.id)}</b></td>
                <td>${isOcc ? `<b>${esc(shipName)}</b>` : `<span style="color:var(--text-muted)">Vacant</span>`}</td>
                <td style="min-width:190px">
                  ${isOcc ? `
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                      <span class="dwell-node" data-berth="${esc(b.id)}" style="font-family:var(--font-mono)">${formatDwell(dwellSec)}</span>
                      <span style="color:var(--text-muted)">/ 7m</span>
                    </div>
                    <div class="stat-bar"><div class="stat-bar-fill ${barCls}" style="width:${pct}%"></div></div>
                  ` : '<span style="color:var(--text-muted)">—</span>'}
                </td>
                <td>
                  ${isOcc ? `<span class="badge-tag ${barCls}">${winLabel}</span>` : `<span class="badge-tag ${b.status === 'Maintenance' ? 'bd' : ''}">${esc(b.status)}</span>`}
                </td>
                <td>
                  ${isOcc ? `<button class="btn btn-primary sm" data-a="dep" data-i="${esc(shipName)}">Depart</button>` : `
                    <button class="btn btn-secondary sm" data-a="tb" data-i="${esc(b.id)}">${b.status === "Vacant" ? "Set Maintenance" : "Reopen"}</button>
                  `}
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>

      ${departed.length ? `
        <details style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle)">
          <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--text-secondary)">Completed (${departed.length} departed) ▾</summary>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
            ${departed.map(function(s) {
              return `<span class="summary-chip"><b>${esc(s.name || s.n)}</b> · ${(s.turnaround_min || 6.2).toFixed(1)} min <span class="badge-tag ok">Departed</span></span>`;
            }).join("")}
          </div>
        </details>
      ` : ''}
    </div>
  </div>`;
};

// 3. ===== Allocation Desk (Dark Zone, Boarding-Pass Ticket) =====
V.allocation = function() {
  var waitingVessels = waiting();
  var rec = REC;
  var selectedShip = SEL || (waitingVessels[0] ? (waitingVessels[0].name || waitingVessels[0].n) : null);
  var targetShip = (D.ships || []).find(function(s) { return (s.name || s.n) === selectedShip; });
  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var whStats = Selectors.getWarehouseStats();
  var k = D.kpis || { avgTurnaround: 6.2, idleCranes: { count: craneStats.idle }, dockOccupancy: { occupied: berthStats.occupied, total: berthStats.total } };

  var berths = berthStats.list.filter(function(b) { return b.status === "Vacant"; });
  if (!berths.length && berthStats.list.length) berths = berthStats.list;

  var cranes = craneStats.list.filter(function(c) { return c.status === "Idle"; });
  if (!cranes.length && craneStats.list.length) cranes = craneStats.list;

  var vehicles = vehStats.list.filter(function(v) { return v.status === "Idle"; });
  if (!vehicles.length && vehStats.list.length) vehicles = vehStats.list;

  var rawDrivers = D.drivers || [];
  var availableDrivers = rawDrivers.filter(function(d) { return (d.duty || d.status) === "Available"; });
  var drivers = availableDrivers.length ? availableDrivers : rawDrivers;

  var warehouses = whStats.list;

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Allocation Desk</h2>
        <p>Assign berth, crane, truck, driver, warehouse, and dispatch for waiting vessels.</p>
      </div>
    </div>

    <!-- Slim Before -> After Impact Strip -->
    <div class="impact-strip">
      <div class="impact-strip-item">
        <span style="color:var(--text-secondary)">Turnaround</span>
        <b style="font-family:var(--font-mono)">${k.avgTurnaround.toFixed(1)} min → <span style="color:var(--status-ok)">5.8 min</span></b>
      </div>
      <div class="impact-strip-item">
        <span style="color:var(--text-secondary)">Berth occupancy</span>
        <b style="font-family:var(--font-mono)">${berthStats.occupied}/${berthStats.total} → <span style="color:var(--accent)">${Math.min(berthStats.total, berthStats.occupied + 1)}/${berthStats.total}</span></b>
      </div>
      <div class="impact-strip-item">
        <span style="color:var(--text-secondary)">Cranes idle</span>
        <b style="font-family:var(--font-mono)">${craneStats.idle} → ${Math.max(0, craneStats.idle - 1)} idle</b>
      </div>
    </div>

    <div class="grid-12">
      <!-- Left: Waiting Vessels Queue -->
      <div class="col-4">
        <div class="panel-light">
          <div class="panel-header">
            <h3><span>Waiting Vessels</span></h3>
            <span class="badge-tag ok">${waitingVessels.length} in queue</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${waitingVessels.length ? waitingVessels.map(function(s) {
              var name = s.name || s.n;
              var isSel = name === selectedShip;
              return `<div style="background:${isSel ? 'var(--accent-soft)' : 'var(--surface-subtle)'};border:1px solid ${isSel ? 'var(--accent)' : 'var(--border-subtle)'};border-radius:var(--radius-md);padding:10px 12px;cursor:pointer" data-a="pickShip" data-i="${esc(name)}">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <b style="font-size:14px;color:var(--text-primary)">${esc(name)}</b>
                  <span class="badge-tag ${prc(s.priority)}">${esc(s.priority || "Medium")}</span>
                </div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px">${nbox(name)} containers · ${esc(s.cargo_type || "General")}</div>
              </div>`;
            }).join("") : emptyRecoveryBar("No vessels currently waiting in queue. Generate arrivals or register a vessel to continue.")}
          </div>
        </div>
      </div>

      <!-- Right: Single Ticket Card with 2-Column 6-Field Form -->
      <div class="col-8">
        ${targetShip ? `
          <div class="ticket-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--border-subtle)">
              <div>
                <h3 style="font-size:18px;margin:0">${esc(targetShip.name || targetShip.n)}</h3>
                <div style="font-size:13px;color:var(--text-secondary)">${nbox(targetShip.name || targetShip.n)} containers · ${esc(targetShip.cargo_type || "General")} · ${esc(targetShip.priority || "Medium")} priority</div>
              </div>
              <span class="badge-tag ok">Ready to assign</span>
            </div>

            <div class="alloc-form-grid">
              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>1. Berth</span>
                  <div class="pop-wrap" data-pop="ab">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ab' ? 'active' : ''}" data-a="togglePop" data-i="ab">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ab' ? 'show' : ''}">
                      <h5><span>Berth Score</span><button class="pop-close" data-a="closeWhyPop">✕</button></h5>
                      <div class="factor-row"><span>Draft clearance:</span><b>100%</b></div>
                      <div class="factor-row"><span>Turnaround fit:</span><b>95%</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ab">${opt((rec && rec.recommendation && rec.recommendation.berth && rec.recommendation.berth.candidates ? rec.recommendation.berth.candidates.map(function(c){return [c.id, c.id + ' (' + c.score + ' pts)'];}) : berths.map(function(b){return [b.id, b.id + ' (' + (b.status || 'Vacant') + ')'];})), rec && rec.recommendation ? rec.recommendation.berth.choice : (berths[0] ? berths[0].id : 'B1'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>2. Crane</span>
                  <div class="pop-wrap" data-pop="ac">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ac' ? 'active' : ''}" data-a="togglePop" data-i="ac">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ac' ? 'show' : ''}">
                      <h5><span>Crane Score</span><button class="pop-close" data-a="closeWhyPop">✕</button></h5>
                      <div class="factor-row"><span>Health:</span><b>95%</b></div>
                      <div class="factor-row"><span>Proximity:</span><b>92%</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ac">${opt((rec && rec.recommendation && rec.recommendation.crane && rec.recommendation.crane.candidates ? rec.recommendation.crane.candidates.map(function(c){return [c.id, 'Crane ' + c.id + ' (' + c.score + ' pts)'];}) : cranes.map(function(c){return [c.id, 'Crane ' + c.id + ' (' + (c.status || 'Idle') + ')'];})), rec && rec.recommendation ? rec.recommendation.crane.choice : (cranes[0] ? cranes[0].id : 'QC-03'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>3. Truck</span>
                  <div class="pop-wrap" data-pop="at">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'at' ? 'active' : ''}" data-a="togglePop" data-i="at">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'at' ? 'show' : ''}">
                      <h5><span>Truck Score</span><button class="pop-close" data-a="closeWhyPop">✕</button></h5>
                      <div class="factor-row"><span>Fuel &amp; health:</span><b>90%</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="at">${opt(vehicles.map(function(v){return [v.id, 'Truck ' + v.id + ' (Fuel ' + Math.round(v.fuel_pct || 85) + '%)'];}), rec && rec.recommendation ? rec.recommendation.vehicle.choice : (vehicles[0] ? vehicles[0].id : 'TRK-101'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>4. Driver</span>
                  <div class="pop-wrap" data-pop="ad">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ad' ? 'active' : ''}" data-a="togglePop" data-i="ad">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ad' ? 'show' : ''}">
                      <h5><span>Driver Score</span><button class="pop-close" data-a="closeWhyPop">✕</button></h5>
                      <div class="factor-row"><span>Shift availability:</span><b>Ready</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ad">${opt(drivers.map(function(d){return [d.name, d.name + ' (' + (d.duty || d.status || 'Available') + ')'];}), rec && rec.recommendation && rec.recommendation.driver ? rec.recommendation.driver.choice : (drivers[0] ? drivers[0].name : 'Ravi Patil'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>5. Warehouse Block</span>
                  <div class="pop-wrap" data-pop="aw">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'aw' ? 'active' : ''}" data-a="togglePop" data-i="aw">Why?</button>
                    <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'aw' ? 'show' : ''}">
                      <h5><span>Warehouse Headroom</span><button class="pop-close" data-a="closeWhyPop">✕</button></h5>
                      <div class="factor-row"><span>Lowest utilization selected first</span></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="aw">${opt(warehouses.map(function(w){return [w.id || w.name, (w.name || w.id) + ' (' + (w.utilization_pct || 40) + '% full)'];}), rec && rec.recommendation ? rec.recommendation.warehouse.choice : (warehouses[0] ? (warehouses[0].id || warehouses[0].name) : 'WH-1'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>6. Outbound Route</span>
                  <div class="pop-wrap" data-pop="ar">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ar' ? 'active' : ''}" data-a="togglePop" data-i="ar">Why?</button>
                    <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'ar' ? 'show' : ''}">
                      <h5><span>Dispatch Route</span><button class="pop-close" data-a="closeWhyPop">✕</button></h5>
                      <div class="factor-row"><span>Fastest available inland corridor</span></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ar">${opt(DEST.map(function(d){return [d, d];}), rec && rec.recommendation ? rec.recommendation.dispatch.choice : DEST[0])}</select>
              </div>
            </div>

            <div style="margin-top:16px">
              <button class="btn btn-primary" style="width:100%" data-a="approveAlloc" data-i="${esc(targetShip.name || targetShip.n)}">
                ${iconSvg("check", 16)} <span>Approve Allocation Plan</span>
              </button>
            </div>
          </div>
        ` : `
          <div class="panel-light" style="text-align:center;padding:32px 20px">
            <p style="color:var(--text-secondary);margin:0">Select a waiting vessel on the left to review and approve its berth assignment.</p>
          </div>
        `}
      </div>
    </div>
  </div>`;
};

// 4. ===== Equipment (Vehicles, Drivers, Cranes, Maintenance Tabs) =====
V.equipment = function() {
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var cranes = craneStats.list;
  var vehicles = vehStats.list;
  var drivers = D.drivers || [];
  var maint = Selectors.getMaintenanceTickets();
  var tab = ACTIVE_TAB || "vehicles";

  var activeVehicles = vehStats.active;
  var lowFuelVehicles = vehStats.lowFuel;
  var maintCranes = cranes.filter(function(c) { return c.status === "Maintenance" || c.health < 70; });

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Terminal Equipment & Fleet Telemetry</h2>
        <p>${vehicles.length} terminal haulers · ${cranes.length} quay cranes · ${drivers.length} drivers on duty</p>
      </div>
      <div style="display:flex;gap:8px">
        <span class="badge-tag ok">Telemetry: Simulated, Adapter Ready</span>
      </div>
    </div>

    <!-- Summary Chips -->
    <div class="summary-chips">
      <span class="summary-chip">
        <span class="badge-tag ${lowFuelVehicles.length ? 'wa' : 'ok'}">${lowFuelVehicles.length}</span>
        <span>${lowFuelVehicles.length === 1 ? 'truck needs fuel' : 'trucks need fuel'}</span>
      </span>
      <span class="summary-chip">
        <span class="badge-tag ${maintCranes.length ? 'bd' : 'ok'}">${maintCranes.length}</span>
        <span>${maintCranes.length === 1 ? 'crane needs attention' : 'cranes need attention'}</span>
      </span>
      <span class="summary-chip">
        <span class="badge-tag ${maint.length ? 'wa' : 'ok'}">${maint.length}</span>
        <span>open maintenance ${maint.length === 1 ? 'ticket' : 'tickets'}</span>
      </span>
    </div>

    <!-- Tabs Header -->
    <div style="display:flex;gap:6px;margin-bottom:12px;border-bottom:1px solid var(--border-subtle);padding-bottom:8px;overflow-x:auto">
      <button class="btn ${tab === 'vehicles' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="vehicles">Trucks (${vehicles.length})</button>
      <button class="btn ${tab === 'cranes' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="cranes">Cranes (${cranes.length})</button>
      <button class="btn ${tab === 'drivers' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="drivers">Drivers (${drivers.length})</button>
      <button class="btn ${tab === 'maint' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="maint">Maintenance (${maint.length})</button>
    </div>

    <!-- Active Tab Table -->
    <div class="panel-light" style="padding:0;overflow-x:auto">
      ${tab === 'vehicles' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Truck</th>
              <th>Status</th>
              <th>Fuel Level</th>
              <th>Engine Health</th>
              <th class="num">Distance</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${vehicles.map(function(v) {
              return `<tr>
                <td><b>Truck ${esc(v.id)}</b></td>
                <td><span class="badge-tag ${cls(v.status)}">${esc(v.status)}</span></td>
                <td style="width:150px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${Math.round(v.fuel_pct)}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(v.fuel_pct)}" style="width:${v.fuel_pct}%"></div></div>
                </td>
                <td style="width:150px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${Math.round(v.health_pct)}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(v.health_pct)}" style="width:${v.health_pct}%"></div></div>
                </td>
                <td class="num">${(v.distance_km || 0).toFixed(1)} km</td>
                <td>
                  <div style="display:flex;gap:6px;align-items:center">
                    <button class="btn btn-secondary sm" data-a="rf" data-i="${esc(v.id)}">Refuel</button>
                    <details class="action-menu">
                      <summary class="btn btn-secondary sm">⋯</summary>
                      <div class="action-menu-list">
                        <button class="btn btn-secondary sm" style="width:100%" data-a="tt" data-i="${esc(v.id)}">${v.status === 'Maintenance' ? 'Return to Idle' : 'Send to Service'}</button>
                      </div>
                    </details>
                  </div>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : tab === 'cranes' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Crane</th>
              <th>Status</th>
              <th>Mechanical Health</th>
              <th>Utilization</th>
              <th class="num">Berth Distance</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${cranes.map(function(c) {
              return `<tr>
                <td><b>Crane ${esc(c.id)}</b></td>
                <td><span class="badge-tag ${cls(c.status)}">${esc(c.status)}</span></td>
                <td style="width:160px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${c.health}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(c.health)}" style="width:${c.health}%"></div></div>
                </td>
                <td style="width:160px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${c.utilization}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ok" style="width:${c.utilization}%"></div></div>
                </td>
                <td class="num">${c.distance_m || 10} m</td>
                <td>
                  <button class="btn btn-secondary sm" data-a="tc" data-i="${esc(c.id)}">
                    ${c.status === 'Maintenance' ? 'Return to Idle' : 'Send to Service'}
                  </button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : tab === 'drivers' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Driver Name</th>
              <th>Duty Status</th>
              <th>Shift Hours</th>
              <th>Completed Trips</th>
              <th>Assigned Vehicle</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${drivers.map(function(d) {
              var dutyStatus = d.duty || d.status || 'Available';
              return `<tr>
                <td><b>${esc(d.name)}</b></td>
                <td><span class="badge-tag ${cls(dutyStatus)}">${esc(dutyStatus)}</span></td>
                <td style="font-family:var(--font-mono)">${(d.hours_worked || d.hours_today || 4).toFixed(1)} hrs</td>
                <td style="font-family:var(--font-mono)">${d.trips || d.trips_today || 6}</td>
                <td><b style="font-family:var(--font-mono)">${esc(d.current_vehicle || '-')}</b></td>
                <td>
                  <button class="btn btn-secondary sm" data-a="td" data-i="${esc(d.id)}">
                    ${dutyStatus === 'Available' ? 'Set Off Duty' : 'Set Available'}
                  </button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : `
        <table class="port-table">
          <thead>
            <tr>
              <th>Ticket ID</th>
              <th>Asset</th>
              <th>Type</th>
              <th>Work Order</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${maint.map(function(m) {
              var assetId = m.asset_id || m.asset || "—";
              var assetLabel = assetId.indexOf("QC") === 0 ? assetId + " (Quay Crane)" : (assetId.indexOf("TRK") === 0 ? assetId + " (Haul Truck)" : assetId);
              var isOpen = m.status ? m.status === 'Open' : !m.done;
              return `<tr>
                <td style="font-family:var(--font-mono)">#${esc(m.id)}</td>
                <td><b>${esc(assetLabel)}</b></td>
                <td>${esc(m.type || "Scheduled / Fault")}</td>
                <td>${esc(m.task || m.work || m.description || "—")}</td>
                <td><span class="badge-tag ${isOpen ? 'bd' : 'ok'}">${isOpen ? 'Open' : 'Resolved'}</span></td>
                <td>
                  ${isOpen ? `<button class="btn btn-primary sm" data-a="rm" data-i="${esc(m.id)}">Resolve</button>` : '<span style="color:var(--text-light-mu)">Resolved</span>'}
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      `}
    </div>
  </div>`;
};

// 5. ===== Yard & Cargo (Compact Stage Bar + Vessel-Grouped Table) =====
V.yard = function() {
  var berths = D.berths || [];
  var conts = (D.conts || []).filter(function(c) { return c.direction !== 'export'; });
  var stageLabels = ["Waiting", "Allocated", "At dock", "In transit", "Delivered"];
  var stageCounts = [0, 0, 0, 0, 0];
  conts.forEach(function(c) {
    var st = c.s !== undefined ? c.s : c.stage;
    if (st >= 0 && st <= 4) stageCounts[st]++;
  });

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Yard &amp; Cargo</h2>
        <p>Track container progress from vessel discharge to final delivery.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input id="q" class="form-input" style="width:240px" placeholder="Search ID, Bill of lading, Booking no., vessel..." oninput="board(this.value)">
        <button class="btn btn-primary sm" data-a="openContainerDrawer">
          ${iconSvg("container", 14)} <span>Add Container</span>
        </button>
      </div>
    </div>

    <!-- Compact 5-Stage Bar -->
    <div class="pipeline-bar">
      ${stageLabels.map(function(lbl, idx) {
        return `<div class="pipeline-step-card">
          <span class="pipeline-step-count">${stageCounts[idx]}</span>
          <span class="pipeline-step-label">${idx + 1}. ${lbl}</span>
          <span class="pipeline-step-sub">containers</span>
        </div>`;
      }).join("")}
    </div>

    <!-- Small Quick Dock Target Chips -->
    <div class="summary-chips">
      <span style="font-size:12.5px;font-weight:600;color:var(--text-secondary);align-self:center">Dock berths:</span>
      ${berths.map(function(b) {
        var isFree = b.status === "Vacant";
        return `<span class="summary-chip"><b style="font-family:var(--font-mono)">${esc(b.id)}</b> <span class="badge-tag ${isFree ? 'ok' : ''}">${esc(b.status)}</span></span>`;
      }).join("")}
    </div>

    <!-- Vessel-Grouped Table -->
    <div class="panel-light" style="padding:0;overflow-x:auto" id="brd"></div>
  </div>`;
};

// Board render function for Yard & Cargo
function board(q) {
  q = (q || "").toLowerCase();
  var all = (D.conts || []).filter(function(c) { return c.direction !== 'export'; });
  var L = all.filter(function(c) {
    var id = c.id || "";
    var bl = c.bl || c.bill_of_lading || "";
    var bk = c.bk || c.booking_no || "";
    var sh = c.ship || c.ship_id || "";
    return !q || (id + bl + bk + sh).toLowerCase().indexOf(q) > -1;
  });

  var brd = $("#brd");
  if (!brd) return;

  var groups = {};
  L.forEach(function(c) {
    var st = c.s !== undefined ? c.s : c.stage;
    var sh = c.ship || c.ship_id || "Unassigned";
    var key = sh + "__" + st;
    if (!groups[key]) groups[key] = { ship: sh, stage: st, items: [] };
    groups[key].items.push(c);
  });

  var rows = Object.keys(groups).map(function(k) { return groups[k]; }).sort(function(a, b) {
    return a.stage - b.stage;
  });

  if (!rows.length) {
    brd.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-muted)">No containers match your filter.</div>`;
    return;
  }

  brd.innerHTML = `<table class="port-table">
    <thead>
      <tr>
        <th>Vessel</th>
        <th>Stage</th>
        <th class="num">Containers <span title="TEU (20-ft container units)">(?)</span></th>
        <th>Cargo</th>
        <th>Action</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(function(g) {
        var idsStr = g.items.map(function(c) { return c.id; }).join(",");
        var expKey = g.ship + "_" + g.stage;
        var isExpanded = !!EXPANDED_GROUPS[expKey];
        var stageName = STG[g.stage] || ("Stage " + (g.stage + 1));
        var stCls = g.stage === 4 ? "ok" : (g.stage === 0 ? "wa" : "live");
        return `<tr>
          <td>
            <b>${esc(g.ship)}</b>
            <button type="button" class="btn btn-tertiary sm" style="margin-left:6px" data-a="toggleGroup" data-i="${esc(expKey)}">${isExpanded ? "Hide IDs" : "Show IDs"}</button>
            ${isExpanded ? `
              <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">
                ${g.items.map(function(c) {
                  return `<span class="summary-chip" style="font-size:12px"><b>${esc(c.id)}</b> · Bill of lading: ${esc(c.bill_of_lading || c.bl || '—')} · Booking no.: ${esc(c.booking_no || c.bk || '—')}</span>`;
                }).join("")}
              </div>
            ` : ''}
          </td>
          <td><span class="badge-tag ${stCls}">${esc(stageName)}</span> <span class="badge-tag">Import</span></td>
          <td class="num">${g.items.length} containers</td>
          <td>${esc((g.items[0] && g.items[0].cargo_type) || "General")}</td>
          <td>
            ${g.stage < 4 ? `<button class="btn btn-primary sm" data-a="moveGroup" data-i="${esc(idsStr)}" data-t="${g.stage + 1}">Move to next stage</button>` : `<span class="badge-tag ok">Delivered</span>`}
          </td>
        </tr>`;
      }).join("")}
    </tbody>
  </table>`;
}

// Drag & Drop Gestures & Settle Animation
function bindDragAndDrop() {
  var cards = document.querySelectorAll('.cargo-group-card, .cargo-single-card');
  var lanes = document.querySelectorAll('.stage-lane');
  var berths = document.querySelectorAll('.berth-drop-target.highlight');

  cards.forEach(function(card) {
    card.ondragstart = function(e) {
      IS_DRAGGING = true;
      card.classList.add('dragging');
      var ids = card.getAttribute('data-ids') || card.getAttribute('data-id');
      var stage = parseInt(card.getAttribute('data-stage'), 10);
      var shipName = card.getAttribute('data-ship') || '';
      e.dataTransfer.setData('text/plain', JSON.stringify({ ids: ids, fromStage: stage, ship: shipName }));
    };

    card.ondragend = function() {
      IS_DRAGGING = false;
      card.classList.remove('dragging');
      document.querySelectorAll('.stage-lane.drag-over').forEach(function(l) { l.classList.remove('drag-over'); });
      if (PENDING_DIFF) {
        PENDING_DIFF = false;
        applyLiveUpdate();
      }
    };
  });

  lanes.forEach(function(lane) {
    lane.ondragover = function(e) {
      e.preventDefault();
      lane.classList.add('drag-over');
    };
    lane.ondragleave = function() {
      lane.classList.remove('drag-over');
    };
    lane.ondrop = async function(e) {
      e.preventDefault();
      lane.classList.remove('drag-over');
      var targetStage = parseInt(lane.getAttribute('data-stage'), 10);
      var raw = e.dataTransfer.getData('text/plain');
      if (!raw) return;

      try {
        var data = JSON.parse(raw);
        var ids = data.ids.split(',');
        var fromStage = data.fromStage;

        // Validation: single-stage forward only
        if (targetStage !== fromStage + 1) {
          toast("Containers may only advance forward by one stage (" + fromStage + " → " + (fromStage + 1) + ")");
          return;
        }

        // Execute container stage progression
        await API.post('/api/containers/move', { ids: ids, toStage: targetStage });
        toast("Advanced " + ids.length + " containers to stage " + (targetStage + 1));
        await refresh();
        applyLiveUpdate();
      } catch(err) {
        if (err.needsAllocation) {
          ACT.quickAlloc(err.shipId);
        } else {
          toast(err.message || "Failed to move containers");
        }
      }
    };
  });

  berths.forEach(function(target) {
    target.ondragover = function(e) {
      e.preventDefault();
      target.style.borderColor = "var(--signal-orange)";
    };
    target.ondragleave = function() {
      target.style.borderColor = "";
    };
    target.ondrop = async function(e) {
      e.preventDefault();
      target.style.borderColor = "";
      var raw = e.dataTransfer.getData('text/plain');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (data.ship) {
        ACT.quickAlloc(data.ship);
      }
    };
  });
}

// 6. ===== Dispatch & Warehouses (Yard Blocks & Airport Board) =====
V.dispatch = function() {
  var whStats = Selectors.getWarehouseStats();
  var wh = whStats.list;
  var disp = D.disp || D.dispatches || [];
  var activeDisp = disp.filter(function(d) { return d.status !== "Delivered"; });
  var completedDisp = disp.filter(function(d) { return d.status === "Delivered"; });

  function nextDispatchBtn(d) {
    if (d.status === "Planned" || d.status === "Scheduled" || d.status === "Delayed") {
      return `<button type="button" class="btn btn-secondary sm" data-a="advanceDispatch" data-i="${esc(d.id)}">Start loading</button>`;
    }
    if (d.status === "Loading") {
      return `<button type="button" class="btn btn-primary sm" data-a="advanceDispatch" data-i="${esc(d.id)}">Mark en route</button>`;
    }
    if (d.status === "En Route" || d.status === "Departed") {
      return `<button type="button" class="btn btn-primary sm" data-a="advanceDispatch" data-i="${esc(d.id)}">Mark delivered</button>`;
    }
    return `<span class="badge-tag ok">Delivered</span>`;
  }

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Yard Blocks & Intermodal Dispatch</h2>
        <p>Click any storage block to inspect contents, dispatch cargo, or transfer units</p>
      </div>
      <button class="btn btn-primary sm" data-a="openDispatchModal">
        ${iconSvg("dispatch", 14)} <span>Schedule Dispatch</span>
      </button>
    </div>

    <div class="grid-12">
      <!-- Yard Blocks Schematic -->
      <div class="col-6">
        <div class="panel-light">
          <div class="panel-header">
            <h3>${iconSvg("warehouse", 16)} <span>Yard Storage Blocks (Capacity Units)</span></h3>
            <span class="subtitle">${wh.length} Active Storage Zones</span>
          </div>

          <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:12px">
            ${wh.map(function(w) {
              var cap = w.capacity_units;
              var used = w.used_units;
              var util = w.utilization_pct;
              var isNearCap = util >= 80;

              return `<button type="button" data-a="openWarehouseDetail" data-i="${esc(w.id)}" style="text-align:left;cursor:pointer;background:var(--surface-raised);border:1px solid ${isNearCap ? 'var(--status-danger)' : 'var(--surface-border)'};border-radius:var(--radius-md);padding:14px;box-shadow:${isNearCap ? '0 0 10px rgba(229,72,77,0.15)' : 'none'}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px">
                  <b style="font-family:var(--font-heading);font-size:15px;color:var(--text-primary)">${esc(w.name || w.id)}</b>
                  <span class="badge-tag ${isNearCap ? 'bd' : (util > 50 ? 'wa' : 'ok')}">${util}% Full</span>
                </div>
                <div class="stat-bar" style="margin-bottom:8px">
                  <div class="stat-bar-fill ${isNearCap ? 'bd' : (util > 50 ? 'wa' : 'ok')}" style="width:${util}%"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-light-sec)">
                  <span>Capacity: <b style="font-family:var(--font-mono)">${used} / ${cap} units</b></span>
                  <span style="color:var(--live-cyan);font-size:11px">Inspect →</span>
                </div>
                ${isNearCap ? `<div style="margin-top:6px;font-size:11px;color:var(--status-danger-dark);font-weight:600">⚠️ Storage threshold warning (80%+)</div>` : ''}
              </button>`;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Airport-Style Intermodal Departure Board -->
      <div class="col-6">
        <div class="panel-light" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px;background:var(--surface-subtle);color:var(--text-primary);border-bottom:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center">
            <h3 style="font-family:var(--font-heading);font-size:14.5px;display:flex;align-items:center;gap:6px">
              ${iconSvg("clock", 16)} <span>Outbound Departure Board</span>
            </h3>
            <span class="badge-tag ok">Intermodal Live</span>
          </div>

          ${activeDisp.length ? `
            <table class="port-table" style="font-family:var(--font-mono)">
              <thead>
                <tr>
                  <th>Plan ID</th>
                  <th>Destination</th>
                  <th>Units</th>
                  <th>Departs</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${activeDisp.map(function(d) {
                  var sCls = (d.status === "En Route" || d.status === "Departed") ? "ok" : (d.status === "Delayed" ? "bd" : "wa");
                  return `<tr>
                    <td><b>#${esc(d.id)}</b></td>
                    <td>${esc(d.destination)} <span class="badge-tag">Import</span></td>
                    <td>${d.container_count != null ? d.container_count : (d.n != null ? d.n : 0)}</td>
                    <td>${esc(d.departs_at || "18:00")}</td>
                    <td><span class="badge-tag ${sCls}">${esc(d.status)}</span></td>
                    <td>${nextDispatchBtn(d)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          ` : `<div style="padding:16px">${emptyRecoveryBar("No active outbound dispatches. Schedule a dispatch from a warehouse block or reset demo data.")}</div>`}

          ${completedDisp.length ? `
            <details style="padding:10px 16px;border-top:1px solid var(--surface-border)">
              <summary style="cursor:pointer;font-size:12px;font-weight:600;color:var(--text-light-sec)">Completed (${completedDisp.length} delivered) ▾</summary>
              <table class="port-table" style="font-family:var(--font-mono);margin-top:8px">
                <tbody>
                  ${completedDisp.map(function(d) {
                    return `<tr>
                      <td><b>#${esc(d.id)}</b></td>
                      <td>${esc(d.destination)}</td>
                      <td>${d.container_count != null ? d.container_count : 0}</td>
                      <td><span class="badge-tag ok">Delivered</span></td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </details>
          ` : ''}
        </div>
      </div>
    </div>
  </div>`;
};

// 7. ===== Digital Twin Shell (Next-Gen 3D Maritime Command Center) =====
V.twin = function() {
  var vm = (typeof getTwinViewModel === "function")
    ? getTwinViewModel({ ships: D.ships, berths: D.berths, cranes: D.cranes, vehicles: D.vehicles, conts: D.conts })
    : {
        docked: (D.ships || []).filter(function(s) { return s.status === "Docked"; }).length,
        waiting: waiting().length,
        berthsUsed: (D.berths || []).filter(function(b) { return b.status === "Occupied"; }).length,
        berthsTotal: (D.berths || []).length,
        cranesActive: (D.cranes || []).filter(function(c) { return c.status === "Active"; }).length,
        cranesTotal: (D.cranes || []).length,
        trucksIdle: (D.vehicles || []).filter(function(v) { return v.status === "Idle" || v.status === "Loading" || v.status === "Available"; }).length,
        containers: (D.conts || []).length
      };
  var syncInfo = (typeof getLiveSyncStatus === "function")
    ? getLiveSyncStatus(window.TWIN_LAST_SYNC_MS || Date.now(), Date.now())
    : { label: "Live Sync", cls: "badge-tag ok" };

  return `<div class="zone-light" style="padding:16px;display:flex;flex-direction:column;height:calc(100vh - 100px)">
    <!-- Tidy Toolbar -->
    <div class="twin-toolbar">
      <div>
        <h2 style="font-size:20px;margin:0">3D Digital Twin</h2>
        <p style="font-size:13px;color:var(--text-secondary);margin:2px 0 0">Live spatial view of berths, cranes, trucks, and containers.</p>
      </div>
      <div class="twin-kpis-inline">
        <span class="summary-chip" id="twin-chip-docked"><b>${vm.docked}</b> docked · <b>${vm.waiting}</b> waiting</span>
        <span class="summary-chip" id="twin-chip-berths"><b>${vm.berthsUsed}/${vm.berthsTotal}</b> berths</span>
        <span class="summary-chip" id="twin-chip-cranes"><b>${vm.cranesActive}/${vm.cranesTotal}</b> cranes</span>
        <span class="summary-chip" id="twin-chip-trucks"><b>${vm.trucksIdle}</b> trucks idle</span>
        <span class="summary-chip" id="twin-chip-containers"><b>${vm.containers}</b> containers</span>
      </div>
      <div style="display:flex;gap:8px">
        <a href="#allocation" class="btn btn-secondary sm">${iconSvg("bolt", 14)} <span>Allocation Desk</span></a>
        <button class="btn btn-primary sm" data-a="openAssistant"><span>Ask AI</span></button>
      </div>
    </div>

    <!-- Main 3D Viewport & Collapsible Side Panel -->
    <div style="display:flex;gap:12px;flex:1;min-height:0">
      <div style="flex:1;display:flex;flex-direction:column;min-width:0">
        <div class="panel-light" style="flex:1;padding:0;overflow:hidden;display:flex;flex-direction:column">
          <div id="tw" style="flex:1;width:100%;height:100%;min-height:460px;background:#0F172A"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-top:1px solid var(--border-subtle);font-size:12px;color:var(--text-secondary)">
            <span>Left click: Rotate · Scroll: Zoom · Right click: Pan · Click any object to inspect</span>
            <span id="twin-live-sync-badge" class="${syncInfo.cls}">${syncInfo.label}</span>
          </div>
        </div>
      </div>

      <details class="twin-side-details" style="width:320px;overflow-y:auto" open>
        <summary>What-If &amp; AI Controls</summary>
        <div style="margin-top:12px">
          <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;margin-bottom:12px">
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="crane_down">Crane Fault</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="peak_surge">Peak Surge</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="monsoon">Monsoon</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="fuel_cut">Fuel Cut</button>
          </div>

          <div style="border-top:1px solid var(--border-subtle);padding-top:10px;margin-bottom:8px">
            <label style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;margin-bottom:4px">
              <span>Extra Cranes Offline: <b id="v1">0</b></span>
            </label>
            <input type="range" id="r1" min="0" max="4" value="${SC.cd}" style="width:100%" oninput="if(typeof scen==='function')scen()">
          </div>

          <div style="margin-bottom:10px">
            <label style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;margin-bottom:4px">
              <span>Extra Ships Inbound: <b id="v2">0</b></span>
            </label>
            <input type="range" id="r2" min="0" max="4" value="${SC.xs}" style="width:100%" oninput="if(typeof scen==='function')scen()">
          </div>

          <button class="btn btn-primary sm" id="run" data-a="runScen" style="width:100%;margin-bottom:8px">Run Simulation Scenario</button>

          <div id="out" style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-sm);padding:8px 10px;font-size:11.5px;color:var(--text-dark-mu)">
            Adjust sliders or select a preset to benchmark AI turnaround impact.
          </div>
        </div>

        <!-- AI Assistant Quick Prompts -->
        <div class="panel-dark" style="padding:14px">
          <div class="panel-header" style="margin-bottom:8px">
            <h3 style="font-size:13.5px"><span>🤖 Operations AI Assistant</span></h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px" data-a="askChip" data-i="Which berth is available for the next incoming ship?">
              💬 Which berth is available for next ship?
            </button>
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px" data-a="askChip" data-i="Are there any delayed vessels or bottlenecks?">
              💬 Any delayed vessels or bottlenecks?
            </button>
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px" data-a="askChip" data-i="What is the current yard warehouse utilization?">
              💬 What is warehouse utilization?
            </button>
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px" data-a="askChip" data-i="Which crane has highest workload?">
              💬 Which crane has highest workload?
            </button>
          </div>
        </div>
      </details>
    </div>
  </div>`;
};

// 8. ===== Insights (Editorial Layout, Impact Scoreboard, Forecasts) =====
V.insights = function() {
  var imp = D.impact || {
    avgTurnaround: 6.2,
    rows: [
      { metric: "Vessel turnaround", manual: "11.5 min", portSync: "6.2 min", change: "-5.3 min", improvementPct: 46 },
      { metric: "Crane idle time", manual: "34.0%", portSync: "25.0%", change: "-9.0%", improvementPct: 26 },
      { metric: "Yard dwell time", manual: "9.2 hrs", portSync: "5.6 hrs", change: "-3.6 hrs", improvementPct: 39 },
      { metric: "Terminal fuel cost", manual: "₹1.84 Lakh", portSync: "₹1.41 Lakh", change: "-₹0.43 Lakh", improvementPct: 23 },
      { metric: "Direct CO2 emissions", manual: "12.6 tonnes", portSync: "5.8 tonnes", change: "-6.8 tonnes", improvementPct: 54 }
    ]
  };

  var fcast = D.forecast || {
    arrivalsForecast: { intervals: [] },
    predictiveMaintenance: { assets: [] }
  };

  return `<div class="zone-light">
    <!-- State Header -->
    <div class="page-header">
      <div class="page-summary">
        <h2>Impact Scoreboard & Strategic Analytics</h2>
        <p>Measured operational improvements vs legacy Terminal Operating Systems (TOS)</p>
      </div>
    </div>

    <!-- Hero Scoreboard -->
    <div class="panel-light" style="margin-bottom:16px">
      <div style="font-size:12px;color:var(--accent);text-transform:uppercase;letter-spacing:0.6px;font-weight:600;margin-bottom:6px">Operational Summary</div>
      <h3 style="font-family:var(--font-heading);font-size:24px;font-weight:700;margin-bottom:8px;color:var(--text-primary)">
        Turnaround 11.5 min → 6.2 min <span class="badge-tag ok" style="margin-left:8px">-46% faster</span>
      </h3>
      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:16px;margin-top:16px;border-top:1px solid var(--border-subtle);padding-top:16px">
        <div>
          <div style="font-size:12px;color:var(--text-dark-sec)">CO2 Avoided Daily</div>
          <div style="font-family:var(--font-mono);font-size:24px;font-weight:700;color:var(--status-ok)">6.8 Tonnes</div>
          <div style="font-size:11px;color:var(--text-dark-mu)">Through reduced vessel idling & crane re-planning</div>
        </div>
        <div>
          <div style="font-size:12px;color:var(--text-dark-sec)">Estimated Daily Savings</div>
          <div style="font-family:var(--font-mono);font-size:24px;font-weight:700;color:var(--signal-orange)">₹3,84,000 / Day</div>
          <div style="font-size:11px;color:var(--text-dark-mu)">Calculated on diesel fuel, crane electricity & demurrage</div>
        </div>
        <div>
          <div style="font-size:12px;color:var(--text-dark-sec)">Berth Window Compliance</div>
          <div style="font-family:var(--font-mono);font-size:24px;font-weight:700;color:var(--live-cyan)">94.2%</div>
          <div style="font-size:11px;color:var(--text-dark-mu)">Vessels clearing dock within 5 to 7 min target</div>
        </div>
      </div>
      <div style="font-size:11px;color:var(--text-dark-mu);margin-top:12px;border-top:1px dashed var(--surface-subtle);padding-top:8px">
        * Baseline values derived from historical terminal benchmarks at JNPT Nhava Sheva container terminal.
      </div>
    </div>

    <!-- Two Columns: Comparative Matrix & Predictive Maintenance -->
    <div class="grid-12">
      <!-- Comparative Matrix -->
      <div class="col-7">
        <div class="panel-light" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px;background:var(--surface-raised);border-bottom:1px solid var(--surface-border)">
            <h3 style="font-size:14.5px">PortSync vs Conventional Manual TOS</h3>
          </div>
          <table class="port-table">
            <thead>
              <tr>
                <th>Operational Metric</th>
                <th>Manual TOS</th>
                <th>PortSync</th>
                <th>Improvement</th>
              </tr>
            </thead>
            <tbody>
              ${(imp.rows || []).map(function(r) {
                return `<tr>
                  <td><b>${esc(r.metric)}</b></td>
                  <td style="color:var(--text-light-sec)">${esc(r.manual)}</td>
                  <td><b style="color:var(--status-ok-dark);font-family:var(--font-mono)">${esc(r.portSync)}</b></td>
                  <td><span class="badge-tag ok">${esc(r.change)}</span></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Predictive Maintenance & Arrivals Forecast -->
      <div class="col-5">
        <div class="panel-light">
          <div class="panel-header">
            <h3><span>2-Hour Arrivals Forecast</span></h3>
            <span class="badge-tag ok">Moving Average Model</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">
            ${(fcast.arrivalsForecast && fcast.arrivalsForecast.intervals || []).map(function(w) {
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:var(--surface-raised);border-radius:var(--radius-sm)">
                <span style="font-size:12.5px;color:var(--text-light-pri)">${esc(w.interval)}</span>
                <span style="font-family:var(--font-mono);font-size:12.5px;font-weight:700;color:var(--status-ok-dark)">${w.expectedVessels} vessels (~${w.estimatedContainerVolume} conts)</span>
              </div>`;
            }).join("")}
          </div>

          <div class="panel-header">
            <h3><span>Asset Predictive Wear Ranking</span></h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${(fcast.predictiveMaintenance && fcast.predictiveMaintenance.assets || []).slice(0, 3).map(function(a) {
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-left:3px solid ${a.riskLevel === 'high' ? 'var(--status-danger)' : 'var(--status-warning)'};background:var(--surface-raised);border-radius:var(--radius-sm)">
                <div>
                  <b style="font-size:12.5px">${esc(a.id)} (${esc(a.type)})</b>
                  <div style="font-size:11px;color:var(--text-light-sec)">${esc(a.recommendation)}</div>
                </div>
                <span class="badge-tag ${a.riskLevel === 'high' ? 'bd' : 'wa'}">Risk ${a.riskScore}%</span>
              </div>`;
            }).join("")}
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 9. ===== Driver Console (Dedicated Operator Mobile / In-Cab Dashboard) =====
V.driver = function() {
  var drivers = D.drivers || [];
  var trucks = D.vehicles || D.trucks || [];
  var conts = (D.conts || []).filter(function(c) { return c.direction !== 'export'; });

  var activeDriverName = window.ACTIVE_DRIVER_NAME || (drivers[0] && drivers[0].name) || "Ravi Patil";
  var driver = drivers.find(function(d) { return d.name === activeDriverName || String(d.id) === String(activeDriverName); }) || drivers[0] || {
    name: "Ravi Patil",
    duty: "Available",
    hours_today: 4.5,
    trips: 12,
    skill: 0.88
  };

  // Find linked or active truck
  var driverIndex = drivers.indexOf(driver);
  var truck = trucks[driverIndex % Math.max(1, trucks.length)] || trucks[0] || {
    id: "TRK-101",
    fuel_pct: 82,
    health_pct: 95,
    status: "Moving",
    distance_km: 18.4,
    fuel_used_l: 27.6
  };

  // Find active container mission for this driver/vehicle
  var activeMission = conts.find(function(c) {
    return c.stage === 3 || c.stage === 2;
  });

  // Available missions waiting at quay/dock
  var readyMissions = conts.filter(function(c) {
    return c.stage === 1;
  });

  var isDuty = driver.duty === "Available" || driver.duty === "On trip";

  return `<div class="zone-dark">
    <!-- Driver Header & Identity Bar -->
    <div class="page-header">
      <div class="page-summary">
        <h2>In-Cab Terminal Tractor Console</h2>
        <p>Operational task dispatch, yard guidance and safety telemetry</p>
      </div>
      <div style="display:flex;align-items:center;gap:10px">
        <label style="font-size:12.5px;color:var(--text-dark-sec);display:flex;align-items:center;gap:6px">
          <span>Active Driver:</span>
          <select id="driver-selector" style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);color:var(--text-primary);padding:6px 10px;border-radius:var(--radius-md)" data-a="switchDriver">
            ${drivers.map(function(d) {
              return `<option value="${esc(d.name)}" ${d.name === driver.name ? 'selected' : ''}>${esc(d.name)} (${esc(d.duty)})</option>`;
            }).join("")}
          </select>
        </label>
        <button class="btn ${driver.duty === 'Available' ? 'btn-secondary' : 'btn-primary'} sm" data-a="td" data-i="${esc(driver.id || driver.name)}">
          ${driver.duty === 'Available' ? 'Set Off Duty' : 'Set Available'}
        </button>
      </div>
    </div>

    <!-- Active Mission Hero Card -->
    <div class="grid-12" style="margin-bottom:16px">
      <div class="col-8">
        <div class="panel-dark" style="border-left:4px solid var(--signal-orange);height:100%">
          <div class="panel-header">
            <h3>${iconSvg("truck", 18)} <span>Active Haulage Mission</span></h3>
            <span class="badge-tag ${activeMission ? 'live' : 'ok'}">${activeMission ? (activeMission.stage === 2 ? 'At Quay · Ready to Hook' : 'In Transit') : 'Ready for Dispatch'}</span>
          </div>

          ${activeMission ? `
            <div style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:16px;margin-bottom:16px">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
                <div>
                  <span style="font-size:11px;color:var(--text-dark-mu);letter-spacing:1px;text-transform:uppercase">Assigned Container</span>
                  <h3 style="font-family:var(--font-mono);font-size:20px;color:var(--live-cyan);margin:2px 0">${esc(activeMission.id)}</h3>
                  <div style="font-size:12.5px;color:var(--text-dark-sec)">
                    <b>${esc(activeMission.ship_id || 'Harbor Vessel')}</b> · ${esc(activeMission.cargo_type || 'General')} · Manifest BL: ${esc(activeMission.bill_of_lading || 'BL-88000')}
                  </div>
                </div>
                <span class="badge-tag ${activeMission.priority === 'High' ? 'bd' : 'ok'}">${esc(activeMission.priority || 'Normal')} Priority</span>
              </div>

              <!-- Route Stages -->
              <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;background:var(--surface-subtle);padding:12px;border-radius:var(--radius-sm);margin-bottom:16px">
                <div>
                  <small style="color:var(--text-dark-mu)">PICKUP POINT</small>
                  <div style="font-weight:600;font-size:14px">${esc(activeMission.location || 'Quayside Crane QC-01')}</div>
                </div>
                <div style="color:var(--signal-orange)">➔➔</div>
                <div>
                  <small style="color:var(--text-dark-mu)">DROP-OFF TARGET</small>
                  <div style="font-weight:600;font-size:14px">${esc(activeMission.warehouse_id ? 'Yard Block ' + activeMission.warehouse_id : 'Storage Yard Block A')}</div>
                </div>
              </div>

              <!-- Mission Action Button -->
              ${activeMission.stage === 2 ? `
                <button class="btn btn-primary" style="width:100%;padding:14px;font-size:15px;display:flex;align-items:center;justify-content:center;gap:8px" data-a="driverLoad" data-i="${esc(activeMission.id)}">
                  ${iconSvg("truck", 18)} <span>Confirm Container Loaded on Chassis & Begin Transit</span>
                </button>
              ` : `
                <button class="btn btn-primary" style="width:100%;padding:14px;font-size:15px;background:var(--status-ok);display:flex;align-items:center;justify-content:center;gap:8px" data-a="driverDeliver" data-i="${esc(activeMission.id)}">
                  ${iconSvg("check", 18)} <span>Confirm Delivery to Storage Bay & Release Chassis</span>
                </button>
              `}
            </div>
          ` : `
            <div style="padding:28px 16px;text-align:center;background:var(--fjord-blue-raised);border-radius:var(--radius-md);margin-bottom:16px">
              <div style="font-size:32px;margin-bottom:8px">🚛</div>
              <h4 style="font-size:16px;color:var(--text-primary);margin-bottom:6px">Standing By in Tractor Staging Area</h4>
              <p style="font-size:13px;color:var(--text-dark-sec);max-width:440px;margin:0 auto 16px">
                No active container is currently hitched to your vehicle. Select an approved manifest container from the queue below to begin your next haul.
              </p>
              ${readyMissions.length ? `
                <span class="badge-tag ok" style="padding:6px 14px;font-size:12px">Ready for Dispatch · Select a mission from the table below</span>
              ` : `
                <span class="badge-tag ok">All quayside containers currently dispatched</span>
              `}
            </div>
          `}

          <!-- Safety & Yard Traffic Bulletin -->
          <div style="display:flex;gap:12px;align-items:center;background:rgba(238,141,61,0.1);border:1px solid rgba(238,141,61,0.25);border-radius:var(--radius-sm);padding:10px 12px">
            <span style="color:var(--signal-orange)">⚠️</span>
            <div style="font-size:12px;color:var(--text-dark-sec)">
              <b>Yard Speed Advisory:</b> Max 25 km/h on main spine roadway. Yield right-of-way to straddle carriers at Crossroad 4.
            </div>
          </div>
        </div>
      </div>

      <!-- Assigned Machine / Vehicle Telemetry -->
      <div class="col-4">
        <div class="panel-dark" style="height:100%">
          <div class="panel-header">
            <h3><span>Vehicle Telemetry</span></h3>
            <span class="badge-tag live">${esc(truck.id)}</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:14px">
            <!-- Fuel Gauge -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text-dark-sec)">Diesel Tank Level</span>
                <b style="font-family:var(--font-mono);color:${truck.fuel_pct < 35 ? 'var(--status-danger)' : 'var(--live-cyan)'}">${Math.round(truck.fuel_pct)}%</b>
              </div>
              <div class="gauge-bar">
                <div class="gauge-fill" style="width:${truck.fuel_pct}%;background:${truck.fuel_pct < 35 ? 'var(--status-danger)' : 'var(--live-cyan)'}"></div>
              </div>
              <div style="display:flex;justify-content:flex-end;margin-top:6px">
                <button class="btn btn-secondary sm" style="font-size:11px;padding:2px 8px" data-a="rf" data-i="${esc(truck.id)}">Refuel to 100%</button>
              </div>
            </div>

            <!-- Health Gauge -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text-dark-sec)">Engine & Hydraulics</span>
                <b style="font-family:var(--font-mono);color:var(--status-ok)">${Math.round(truck.health_pct)}% Health</b>
              </div>
              <div class="gauge-bar">
                <div class="gauge-fill" style="width:${truck.health_pct}%;background:var(--status-ok)"></div>
              </div>
            </div>

            <!-- Stats Table -->
            <div style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-sm);padding:10px;font-size:12px;display:flex;flex-direction:column;gap:6px">
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-dark-mu)">Shift Hours:</span>
                <b>${driver.hours_today} hrs / 10.0h max</b>
              </div>
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-dark-mu)">Completed Trips:</span>
                <b>${driver.trips} Hauls</b>
              </div>
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-dark-mu)">Distance Logged:</span>
                <b>${truck.distance_km || 14.2} km</b>
              </div>
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-dark-mu)">Driver Skill Rating:</span>
                <b style="color:var(--live-cyan)">${Math.round((driver.skill || 0.85) * 100)}% Proficiency</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Ready Missions Queue Table -->
    <div class="panel-light" style="padding:0;overflow-x:auto">
      <div class="panel-header" style="padding:14px 16px;margin-bottom:0;border-bottom:1px solid var(--border-subtle)">
        <h3><span>Transfer Manifest Queue</span></h3>
        <span class="subtitle">${readyMissions.length} containers ready</span>
      </div>

      <table class="port-table">
        <thead>
          <tr>
            <th>Container ID</th>
            <th>Vessel</th>
            <th>Cargo Type</th>
            <th>Priority</th>
            <th>Current Location</th>
            <th>Destination</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${readyMissions.length ? readyMissions.slice(0, 10).map(function(c) {
            return `<tr>
              <td><b style="font-family:var(--font-mono)">${esc(c.id)}</b></td>
              <td>${esc(c.ship_id)}</td>
              <td>${esc(c.cargo_type || 'General')}</td>
              <td><span class="badge-tag ${c.priority === 'High' ? 'bd' : 'ok'}">${esc(c.priority)}</span></td>
              <td>${esc(c.location || 'Dock side')}</td>
              <td>${esc(c.warehouse_id ? 'Block ' + c.warehouse_id : 'Yard Storage')}</td>
              <td>
                <button class="btn btn-primary sm" data-a="acceptMission" data-i="${esc(c.id)}">Claim &amp; Load</button>
              </td>
            </tr>`;
          }).join("") : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:20px">No pending manifest containers waiting.</td></tr>`}
        </tbody>
      </table>
      ${readyMissions.length > 10 ? `
        <details style="padding:10px 16px;border-top:1px solid var(--border-subtle)">
          <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--accent)">Show all (${readyMissions.length - 10} more)</summary>
          <table class="port-table" style="margin-top:8px">
            <tbody>
              ${readyMissions.slice(10).map(function(c) {
                return `<tr>
                  <td><b style="font-family:var(--font-mono)">${esc(c.id)}</b></td>
                  <td>${esc(c.ship_id)}</td>
                  <td>${esc(c.cargo_type || 'General')}</td>
                  <td><span class="badge-tag ${c.priority === 'High' ? 'bd' : 'ok'}">${esc(c.priority)}</span></td>
                  <td>${esc(c.location || 'Dock side')}</td>
                  <td>${esc(c.warehouse_id ? 'Block ' + c.warehouse_id : 'Yard Storage')}</td>
                  <td><button class="btn btn-primary sm" data-a="acceptMission" data-i="${esc(c.id)}">Claim &amp; Load</button></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </details>
      ` : ''}
    </div>
  </div>`;
};

// Aliases for backwards compatibility
V.dashboard = V.pulse;
V.ships = V.arrivals;
V.fleet = V.equipment;
V.containers = V.yard;
V.warehouse = V.dispatch;
V.analytics = V.insights;
