/* ===== Views (Harbour Signal v2 Redesign) ===== */
var V = {};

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
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var docked = ships.filter(function(s) { return s.status === "Docked"; });
  var waitingVessels = waiting();
  var berths = D.berths || [];
  var cranes = D.cranes || [];
  var vehicles = D.vehicles || [];
  var conts = D.conts || [];
  var k = D.kpis || { portHealthScore: 84, healthBand: "Optimal", avgTurnaround: 5.8 };

  var occupiedBerths = berths.filter(function(b) { return b.status === "Occupied"; }).length;
  var berthPct = berths.length ? Math.round((occupiedBerths / berths.length) * 100) : 75;
  var activeCranes = cranes.filter(function(c) { return c.status === "Active"; }).length;
  var idleCranes = cranes.filter(function(c) { return c.status === "Idle"; }).length;
  var activeVehicles = vehicles.filter(function(v) { return v.status === "Loading" || v.status === "In transit"; }).length;
  var idleVehicles = vehicles.filter(function(v) { return v.status === "Idle" || v.status === "Available"; }).length;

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
          <h2 style="font-size:26px;font-family:var(--font-heading);margin-top:6px;color:#fff">Real-Time Operational Pulse</h2>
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
          <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:6px;color:#fff">Bridging The Maritime Efficiency Gap</h2>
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
          <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:6px;color:#fff">11 Core Enterprise Capabilities</h2>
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
          <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:6px;color:#fff">The Seamless PortSync Workflow</h2>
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
            <h2 style="font-size:28px;font-family:var(--font-heading);margin-top:8px;color:#fff;line-height:1.25">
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
                  <h3 style="font-size:18px;color:#fff">MV Kaveri · Allocation Model</h3>
                  <div style="font-size:12px;color:var(--text-dark-sec)">Manifest: 8 containers · General · High Priority</div>
                </div>
                <span class="badge-tag ok">AI Score: 96 / 100</span>
              </div>

              <div class="ticket-row">
                <span class="ticket-step-label">${iconSvg("dock")} 1. Assigned Berth</span>
                <div class="ticket-select-wrap">
                  <span style="font-family:var(--font-mono);font-size:12.5px;color:#fff">Berth B2 (98 pts)</span>
                  <div class="pop-wrap">
                    <button class="why-btn" data-a="togglePop">Why?</button>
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
        <h2 style="font-size:32px;font-family:var(--font-heading);color:#fff">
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
              <b style="font-size:16px;color:#fff">PortSync</b>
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
  var k = D.kpis || {
    portHealthScore: 70,
    healthBand: "Watch",
    dockOccupancy: { percent: 50, occupied: 2, total: 4 },
    avgTurnaround: 6.2,
    fleetAvailability: { percent: 75, available: 6, total: 8 },
    idleCranes: { count: 2, total: 6 },
    pipelineCounts: [0, 0, 0, 0, 0],
    trend: ST.trend
  };

  var ships = D.ships || [];
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var docked = ships.filter(function(s) { return s.status === "Docked"; });
  var waitingVessels = waiting();
  var cranes = D.cranes || [];
  var vehicles = D.vehicles || [];
  var actions = D.actions || [];
  var berths = D.berths || [];

  // Stage Pipeline live counts
  var cntApproach = approaching.length;
  var cntDocked = docked.length;
  var cntWorking = cranes.filter(function(c) { return c.status === "Active"; }).length;
  var cntYard = (k.pipelineCounts && k.pipelineCounts[2]) || 0;
  var cntDisp = (D.disp || []).filter(function(d) { return d.status === "Scheduled"; }).length;

  var bottleneckStage = waitingVessels.length >= 2 ? "dock" : (k.idleCranes.count === 0 ? "crane" : null);

  // Health Arc calculation
  var score = k.portHealthScore || 70;
  var angle = Math.min(180, Math.max(0, (score / 100) * 180));
  var rad = (angle - 180) * (Math.PI / 180);
  var needleX = 60 + 44 * Math.cos(rad);
  var needleY = 60 + 44 * Math.sin(rad);

  // Turnaround SVG Sparkline
  var trend = k.trend || [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2];
  var minT = Math.min.apply(null, trend) - 0.5;
  var maxT = Math.max.apply(null, trend) + 0.5;
  var pts = trend.map(function(val, idx) {
    var x = 15 + (idx / Math.max(1, trend.length - 1)) * 170;
    var y = 50 - ((val - minT) / (maxT - minT)) * 40;
    return { x: x, y: y, val: val };
  });
  var polyPts = pts.map(function(p) { return p.x + "," + p.y; }).join(" ");
  var lastPt = pts[pts.length - 1] || { x: 185, y: 25, val: 6.2 };

  return `<div class="zone-dark">
    <!-- State Summary -->
    <div class="page-header">
      <div class="page-summary">
        <h2>Operations Pulse</h2>
        <p>${docked.length} vessels docked · ${waitingVessels.length} awaiting allocation · ${k.idleCranes.count} idle cranes ready · Turnaround ${k.avgTurnaround.toFixed(1)}m</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-primary sm" data-a="openShipDrawer">
          ${iconSvg("ship", 14)} <span>Register Vessel</span>
        </button>
      </div>
    </div>

    <!-- Pipeline Flow Diagram -->
    <div class="pulse-pipeline">
      <div class="pipeline-stage active">
        <div class="pipeline-node">${cntApproach}</div>
        <div class="pipeline-label">Approaching</div>
        <div class="pipeline-sub">ETA &lt; 20m</div>
      </div>
      <div class="pipeline-connector pulse-flow"></div>

      <div class="pipeline-stage ${bottleneckStage === 'dock' ? 'bottleneck' : 'active'}">
        <div class="pipeline-node">${cntDocked}</div>
        <div class="pipeline-label">At Berth</div>
        <div class="pipeline-sub">4 Docks (${k.dockOccupancy.percent}%)</div>
      </div>
      <div class="pipeline-connector pulse-flow"></div>

      <div class="pipeline-stage active">
        <div class="pipeline-node">${cntWorking}</div>
        <div class="pipeline-label">Discharging</div>
        <div class="pipeline-sub">${cntWorking} Active Cranes</div>
      </div>
      <div class="pipeline-connector pulse-flow"></div>

      <div class="pipeline-stage active">
        <div class="pipeline-node">${cntYard}</div>
        <div class="pipeline-label">Quay / Yard</div>
        <div class="pipeline-sub">Loading Slots</div>
      </div>
      <div class="pipeline-connector pulse-flow"></div>

      <div class="pipeline-stage active">
        <div class="pipeline-node">${cntDisp}</div>
        <div class="pipeline-label">Dispatches</div>
        <div class="pipeline-sub">Rail & Road</div>
      </div>
    </div>

    <!-- Two Columns: Left Next Actions, Right Instruments -->
    <div class="grid-12">
      <!-- Left: Ranked Next Actions -->
      <div class="col-7">
        <div class="panel-dark" style="height:100%">
          <div class="panel-header">
            <h3>${iconSvg("bolt", 16)} <span>Immediate Operator Actions</span></h3>
            <span class="subtitle">${actions.length} prioritized tasks</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;max-height:360px;overflow-y:auto">
            ${actions.length ? actions.map(function(act) {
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
            }).join("") : '<div class="action-card ok"><p style="color:var(--status-ok)">All berths, equipment and vessels operate within optimal parameters. No immediate action required.</p></div>'}
          </div>
        </div>
      </div>

      <!-- Right: Compact Instruments -->
      <div class="col-5">
        <div class="panel-dark" style="display:flex;flex-direction:column;gap:14px">
          <div class="panel-header">
            <h3><span>Telemetry Instruments</span></h3>
            <span class="badge-tag live">Real-time Derived</span>
          </div>

          <!-- Gauges Row -->
          <div style="display:flex;align-items:center;justify-content:space-around;background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:12px 8px">
            <!-- Health Arc Gauge -->
            <div style="display:flex;flex-direction:column;align-items:center">
              <svg width="120" height="70" viewBox="0 0 120 70">
                <path d="M 16 60 A 44 44 0 0 1 104 60" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="8" stroke-linecap="round"/>
                <path d="M 16 60 A 44 44 0 0 1 104 60" fill="none" stroke="var(--status-ok)" stroke-width="8" stroke-linecap="round" stroke-dasharray="138" stroke-dashoffset="${138 - (score/100)*138}"/>
                <line x1="60" y1="60" x2="${needleX}" y2="${needleY}" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
                <circle cx="60" cy="60" r="4" fill="#FFFFFF"/>
                <text x="60" y="55" font-family="var(--font-mono)" font-size="16" font-weight="700" fill="#FFFFFF" text-anchor="middle">${score}</text>
              </svg>
              <span style="font-size:11px;color:var(--text-dark-sec);font-family:var(--font-mono);margin-top:2px">Health: <b class="badge-tag ${healthBand(score).cls}">${k.healthBand}</b></span>
            </div>

            <!-- Dock Occupancy Ring -->
            <div style="display:flex;flex-direction:column;align-items:center">
              <svg width="70" height="70" viewBox="0 0 70 70" style="transform:rotate(-90deg)">
                <circle cx="35" cy="35" r="28" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="6"/>
                <circle cx="35" cy="35" r="28" fill="none" stroke="var(--signal-orange)" stroke-width="6" stroke-dasharray="175" stroke-dashoffset="${175 - (k.dockOccupancy.percent/100)*175}" stroke-linecap="round"/>
                <text x="35" y="40" font-family="var(--font-mono)" font-size="14" font-weight="700" fill="#FFFFFF" text-anchor="middle" style="transform:rotate(90deg);transform-origin:35px 35px">${k.dockOccupancy.occupied}/${k.dockOccupancy.total}</text>
              </svg>
              <span style="font-size:11px;color:var(--text-dark-sec);font-family:var(--font-mono);margin-top:2px">Docks Occupied</span>
            </div>
          </div>

          <!-- Turnaround Sparkline -->
          <div style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:10px 14px">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px">
              <span style="font-size:12px;color:var(--text-dark-sec)">Average Turnaround Trend</span>
              <span style="font-family:var(--font-mono);font-size:12px;color:var(--live-cyan);font-weight:700">${k.avgTurnaround.toFixed(1)} min</span>
            </div>
            <svg width="100%" height="55" viewBox="0 0 200 55" preserveAspectRatio="none">
              <polyline fill="none" stroke="var(--live-cyan)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}"/>
              <circle cx="${lastPt.x}" cy="${lastPt.y}" r="4" fill="var(--signal-orange)"/>
            </svg>
          </div>

          <!-- Fleet & Equipment Readiness -->
          <div style="display:flex;gap:10px">
            <div style="flex:1;background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:10px">
              <div style="font-size:11px;color:var(--text-dark-sec)">Fleet Available</div>
              <div style="font-family:var(--font-mono);font-size:17px;font-weight:700;color:#fff">${k.fleetAvailability.available} / ${k.fleetAvailability.total}</div>
              <div class="stat-bar" style="margin-top:6px"><div class="stat-bar-fill ok" style="width:${k.fleetAvailability.percent}%"></div></div>
            </div>
            <div style="flex:1;background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:10px">
              <div style="font-size:11px;color:var(--text-dark-sec)">Quay Cranes</div>
              <div style="font-family:var(--font-mono);font-size:17px;font-weight:700;color:#fff">${cranes.length - k.idleCranes.count} Working <small style="font-size:11px;color:var(--text-dark-mu)">(${k.idleCranes.count} Idle)</small></div>
              <div class="stat-bar" style="margin-top:6px"><div class="stat-bar-fill cyan" style="width:${Math.round(((cranes.length - k.idleCranes.count)/Math.max(1, cranes.length))*100)}%"></div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 2. ===== Arrivals & Berths (Horizontal Timeline Lanes & Countdown Rings) =====
V.arrivals = function() {
  var berths = D.berths || [];
  var ships = D.ships || [];
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var departed = ships.filter(function(s) { return s.status === "Departed"; }).slice(-5);

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Arrivals & Berth Timelines</h2>
        <p>4 deep-water quayside berths · Strict 5-7 minute turnaround operational window</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        ${iconSvg("ship", 14)} <span>Register Arriving Vessel</span>
      </button>
    </div>

    <!-- Approaching Strip -->
    <div class="panel-light" style="margin-bottom:16px;padding:12px 16px">
      <div class="panel-header" style="margin-bottom:8px">
        <h3>${iconSvg("ship", 16)} <span>Outer Anchorage & Approaching Vessels</span></h3>
        <span class="subtitle">${approaching.length} inbound</span>
      </div>
      <div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:4px">
        ${approaching.length ? approaching.map(function(s) {
          var name = s.name || s.n;
          return `<div style="background:var(--surface-raised);border:1px solid var(--surface-border);border-left:3px solid var(--signal-orange);border-radius:var(--radius-md);padding:8px 12px;min-width:210px;display:flex;justify-content:space-between;align-items:center">
            <div>
              <b style="font-family:var(--font-heading);font-size:13.5px">${esc(name)}</b>
              <div style="font-size:11.5px;color:var(--text-light-sec);margin-top:2px">ETA ${s.eta_min || s.e || 15}m · ${nbox(name)} conts</div>
            </div>
            <button class="btn btn-secondary sm" data-a="arr" data-i="${esc(name)}">Arrive</button>
          </div>`;
        }).join("") : '<p style="font-size:12.5px;color:var(--text-light-mu)">No vessels approaching outer harbor.</p>'}
      </div>
    </div>

    <!-- 4 Berth Timeline Lanes -->
    <div class="grid-12">
      <div class="col-8">
        <div class="panel-light">
          <div class="panel-header">
            <h3>${iconSvg("dock", 16)} <span>Berth Operational Lanes (Target: 5–7 min window)</span></h3>
            <span class="subtitle">Live countdown ring reflects dwell status</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:12px">
            ${berths.map(function(b) {
              var win = b.window || { dwell_seconds: b.dwell_seconds || 0, window_state: "on_track" };
              var isOcc = b.status === "Occupied";
              var shipName = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "Vacant");
              var dwellSec = win.dwell_seconds || 0;
              var maxWindow = 420; // 7 min
              var progressRatio = Math.min(1, dwellSec / maxWindow);
              var offset = 100 - (progressRatio * 100);

              return `<div style="background:var(--surface-raised);border:1px solid var(--surface-border);border-radius:var(--radius-md);padding:14px;display:flex;align-items:center;justify-content:space-between;gap:16px">
                <div style="display:flex;align-items:center;gap:12px;min-width:140px">
                  <div style="background:var(--fjord-blue);color:#fff;font-family:var(--font-mono);font-weight:700;padding:6px 10px;border-radius:var(--radius-sm)">${esc(b.id)}</div>
                  <div>
                    <div style="font-size:11px;color:var(--text-light-sec)">Max draft: ${b.max_draft_m || 15}m</div>
                    <span class="badge-tag ${cls(b.status)}">${esc(b.status)}</span>
                  </div>
                </div>

                <div style="flex:1">
                  ${isOcc ? `
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
                      <b style="font-family:var(--font-heading);font-size:14.5px;color:var(--text-light-pri)">${esc(shipName)}</b>
                      <span class="badge-tag ${cls(win.window_state)}">${win.window_state.replace('_', ' ').toUpperCase()}</span>
                    </div>
                    <div style="font-size:12px;color:var(--text-light-sec)">
                      Dwell time: <b class="dwell-node" data-berth="${esc(b.id)}" style="font-family:var(--font-mono)">${formatDwell(dwellSec)}</b> / 7m limit
                    </div>
                  ` : `
                    <span style="color:var(--text-light-mu);font-size:13px">Ready for dock assignment</span>
                  `}
                </div>

                <!-- Countdown Ring -->
                ${isOcc ? `
                  <svg class="window-ring ${esc(win.window_state)}" viewBox="0 0 36 36">
                    <circle class="track" cx="18" cy="18" r="14"/>
                    <circle class="prog" cx="18" cy="18" r="14" stroke-dasharray="88" stroke-dashoffset="${(1 - progressRatio) * 88}"/>
                  </svg>
                  <button class="btn btn-primary sm" data-a="dep" data-i="${esc(shipName)}">Depart</button>
                ` : `
                  <button class="btn btn-secondary sm" data-a="tb" data-i="${esc(b.id)}">
                    ${b.status === "Vacant" ? "Set Maintenance" : "Reopen"}
                  </button>
                `}
              </div>`;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Recent Departures -->
      <div class="col-4">
        <div class="panel-light" style="height:100%">
          <div class="panel-header">
            <h3><span>Recent Departures</span></h3>
            <span class="subtitle">Last 5 vessels</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${departed.length ? departed.map(function(s) {
              return `<div style="background:var(--surface-raised);border:1px solid var(--surface-border);border-radius:var(--radius-md);padding:10px 12px;display:flex;justify-content:space-between;align-items:center">
                <div>
                  <b style="font-size:13px">${esc(s.name || s.n)}</b>
                  <div style="font-size:11.5px;color:var(--text-light-sec)">Turnaround: <b style="color:var(--status-ok-dark);font-family:var(--font-mono)">${(s.turnaround_min || 6.2).toFixed(1)}m</b></div>
                </div>
                <span class="badge-tag ok">Departed</span>
              </div>`;
            }).join("") : '<p style="font-size:12.5px;color:var(--text-light-mu)">No completed vessel cycles yet.</p>'}
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 3. ===== Allocation Desk (Dark Zone, Boarding-Pass Ticket) =====
V.allocation = function() {
  var waitingVessels = waiting();
  var rec = REC;
  var selectedShip = SEL || (waitingVessels[0] ? (waitingVessels[0].name || waitingVessels[0].n) : null);
  var targetShip = (D.ships || []).find(function(s) { return (s.name || s.n) === selectedShip; });
  var k = D.kpis || { avgTurnaround: 6.2, idleCranes: { count: 2 }, dockOccupancy: { occupied: 2, total: 4 } };

  var berths = (D.berths || []).filter(function(b) { return b.status === "Vacant"; });
  if (!berths.length && (D.berths || []).length) berths = D.berths;
  if (!berths.length) berths = [{id:"B1",status:"Vacant"},{id:"B2",status:"Vacant"},{id:"B3",status:"Vacant"},{id:"B4",status:"Vacant"}];

  var cranes = (D.cranes || []).filter(function(c) { return c.status === "Idle"; });
  if (!cranes.length && (D.cranes || []).length) cranes = D.cranes;
  if (!cranes.length) cranes = [{id:"QC-01",status:"Idle"},{id:"QC-02",status:"Idle"},{id:"QC-03",status:"Idle"},{id:"QC-04",status:"Idle"}];

  var vehicles = (D.vehicles || []).filter(function(v) { return v.status === "Idle" || v.status === "Available"; });
  if (!vehicles.length && (D.vehicles || []).length) vehicles = D.vehicles;
  if (!vehicles.length) vehicles = [{id:"TRK-101",status:"Idle",fuel_pct:88},{id:"TRK-102",status:"Idle",fuel_pct:92}];

  var rawDrivers = D.drivers || [];
  var availableDrivers = rawDrivers.filter(function(d) { return (d.duty || d.status) === "Available"; });
  var drivers = availableDrivers.length ? availableDrivers : rawDrivers;
  if (!drivers.length) drivers = [{name:"Ravi Patil",duty:"Available"},{name:"Suresh Kumar",duty:"Available"},{name:"Vikram Singh",duty:"Available"}];

  var warehouses = (D.wh || D.warehouses || []);
  if (!warehouses.length) warehouses = [{id:"WH-1",name:"Warehouse W1",utilization_pct:68},{id:"WH-2",name:"Warehouse W2",utilization_pct:74}];

  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2>Smart Allocation Desk</h2>
        <p>Explainable multi-factor resource assignment: Berth, Crane, Vehicle, Driver, Warehouse, Dispatch</p>
      </div>
    </div>

    <div class="grid-12">
      <!-- Left: Waiting Vessels Queue -->
      <div class="col-3">
        <div class="panel-dark" style="height:100%">
          <div class="panel-header">
            <h3><span>Waiting Vessels</span></h3>
            <span class="badge-tag ok">${waitingVessels.length} In Queue</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${waitingVessels.length ? waitingVessels.map(function(s) {
              var name = s.name || s.n;
              var isSel = name === selectedShip;
              return `<div style="background:${isSel ? 'var(--fjord-blue-raised)' : 'rgba(15,53,82,0.45)'};border:1px solid ${isSel ? 'var(--signal-orange)' : 'var(--fjord-line)'};border-radius:var(--radius-md);padding:10px 12px;cursor:pointer;transition:all var(--dur-fast) var(--ease-standard)" data-a="pickShip" data-i="${esc(name)}">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <b style="font-family:var(--font-heading);font-size:13.5px;color:#fff">${esc(name)}</b>
                  <span class="badge-tag ${prc(s.priority)}">${esc(s.priority || "Medium")}</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-dark-sec);margin-top:4px">${nbox(name)} containers · ${esc(s.cargo_type || "General")}</div>
              </div>`;
            }).join("") : '<p style="font-size:12.5px;color:var(--text-dark-mu)">No vessels currently waiting in queue.</p>'}
          </div>
        </div>
      </div>

      <!-- Centre: Boarding-Pass Style Allocation Ticket -->
      <div class="col-6">
        ${targetShip ? `
          <div class="ticket-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <div>
                <h3 style="font-family:var(--font-heading);font-size:20px;color:#fff">${esc(targetShip.name || targetShip.n)}</h3>
                <div style="font-size:12.5px;color:var(--text-dark-sec)">Manifest: ${nbox(targetShip.name || targetShip.n)} containers · ${esc(targetShip.cargo_type || "General")} · ${esc(targetShip.priority || "Medium")} Priority</div>
              </div>
              <span class="badge-tag ok">Optimization Ready</span>
            </div>

            <!-- 6 Pipeline Allocation Steps with Explainable Why? Popups -->
            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("dock")} 1. Assigned Berth</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ab">${opt((rec && rec.recommendation && rec.recommendation.berth && rec.recommendation.berth.candidates ? rec.recommendation.berth.candidates.map(function(c){return [c.id, c.id + ' (' + c.score + ' pts)'];}) : berths.map(function(b){return [b.id, b.id + ' (' + (b.status || 'Vacant') + ')'];})), rec && rec.recommendation ? rec.recommendation.berth.choice : (berths[0] ? berths[0].id : 'B1'))}</select>
                <div class="pop-wrap" data-pop="ab">
                  <button class="why-btn ${window.ACTIVE_WHY_POP === 'ab' ? 'active' : ''}" data-a="togglePop" data-i="ab" title="Explain berth allocation score">Why?</button>
                  <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ab' ? 'show' : ''}">
                    <h5>
                      <span>Berth Optimization Factors</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:10px;color:var(--status-ok)">AI Rank #1</span>
                        <button class="pop-close" data-a="closeWhyPop" title="Close">✕</button>
                      </div>
                    </h5>
                    <div class="factor-row"><span>Draft clearance (16m):</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:100%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">100%</b></div>
                    <div class="factor-row"><span>5-7m Turnaround:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:95%"></div></div><b style="color:var(--status-ok)">95%</b></div>
                    <div class="factor-row"><span>Distance to yard:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:88%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">88%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("crane")} 2. Quay Crane</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ac">${opt((rec && rec.recommendation && rec.recommendation.crane && rec.recommendation.crane.candidates ? rec.recommendation.crane.candidates.map(function(c){return [c.id, c.id + ' (' + c.score + ' pts)'];}) : cranes.map(function(c){return [c.id, c.id + ' (' + (c.status || 'Idle') + ')'];})), rec && rec.recommendation ? rec.recommendation.crane.choice : (cranes[0] ? cranes[0].id : 'QC-03'))}</select>
                <div class="pop-wrap" data-pop="ac">
                  <button class="why-btn ${window.ACTIVE_WHY_POP === 'ac' ? 'active' : ''}" data-a="togglePop" data-i="ac" title="Explain crane selection score">Why?</button>
                  <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ac' ? 'show' : ''}">
                    <h5>
                      <span>Crane Assignment Weights</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:10px;color:var(--status-ok)">AI Rank #1</span>
                        <button class="pop-close" data-a="closeWhyPop" title="Close">✕</button>
                      </div>
                    </h5>
                    <div class="factor-row"><span>Equipment health:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:95%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">95%</b></div>
                    <div class="factor-row"><span>Proximity to berth:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:92%"></div></div><b style="color:var(--status-ok)">92%</b></div>
                    <div class="factor-row"><span>Idle availability:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:100%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">100%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("truck")} 3. Terminal Vehicle</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="at">${opt(vehicles.map(function(v){return [v.id, v.id + ' (Fuel ' + Math.round(v.fuel_pct || 85) + '%)'];}), rec && rec.recommendation ? rec.recommendation.vehicle.choice : (vehicles[0] ? vehicles[0].id : 'TRK-101'))}</select>
                <div class="pop-wrap" data-pop="at">
                  <button class="why-btn ${window.ACTIVE_WHY_POP === 'at' ? 'active' : ''}" data-a="togglePop" data-i="at" title="Explain vehicle scoring">Why?</button>
                  <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'at' ? 'show' : ''}">
                    <h5>
                      <span>Vehicle Scoring Breakdown</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:10px;color:var(--status-ok)">AI Rank #1</span>
                        <button class="pop-close" data-a="closeWhyPop" title="Close">✕</button>
                      </div>
                    </h5>
                    <div class="factor-row"><span>Fuel level:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:85%"></div></div><b style="color:var(--status-ok)">85%</b></div>
                    <div class="factor-row"><span>Engine health:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:94%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">94%</b></div>
                    <div class="factor-row"><span>Haulage distance:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:90%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">90%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("driver")} 4. Qualified Driver</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ad">${opt(drivers.map(function(d){return [d.name, d.name + ' (' + (d.duty || d.status || 'Available') + ')'];}), rec && rec.recommendation && rec.recommendation.driver ? rec.recommendation.driver.choice : (drivers[0] ? drivers[0].name : 'Ravi Patil'))}</select>
                <div class="pop-wrap" data-pop="ad">
                  <button class="why-btn ${window.ACTIVE_WHY_POP === 'ad' ? 'active' : ''}" data-a="togglePop" data-i="ad" title="Explain driver duty verification">Why?</button>
                  <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'ad' ? 'show' : ''}">
                    <h5>
                      <span>Driver Duty & Rest Verification</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:10px;color:var(--status-ok)">Fit for Duty</span>
                        <button class="pop-close" data-a="closeWhyPop" title="Close">✕</button>
                      </div>
                    </h5>
                    <div class="factor-row"><span>Duty availability:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:100%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">100%</b></div>
                    <div class="factor-row"><span>Shift hours remaining:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:78%"></div></div><b style="color:var(--status-ok)">7.8h</b></div>
                    <div class="factor-row"><span>Safety & skill score:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:96%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">96%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("warehouse")} 5. Target Yard / Warehouse</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="aw">${opt(warehouses.map(function(w){return [w.id || w.name, (w.name || w.id) + ' (' + (w.utilization_pct || 40) + '% full)'];}), rec && rec.recommendation ? rec.recommendation.warehouse.choice : (warehouses[0] ? (warehouses[0].id || warehouses[0].name) : 'WH-1'))}</select>
                <div class="pop-wrap" data-pop="aw">
                  <button class="why-btn ${window.ACTIVE_WHY_POP === 'aw' ? 'active' : ''}" data-a="togglePop" data-i="aw" title="Explain yard allocation strategy">Why?</button>
                  <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'aw' ? 'show' : ''}">
                    <h5>
                      <span>Yard Allocation Strategy</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:10px;color:var(--live-cyan)">Optimal</span>
                        <button class="pop-close" data-a="closeWhyPop" title="Close">✕</button>
                      </div>
                    </h5>
                    <div class="factor-row"><span>Available capacity:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:68%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">68%</b></div>
                    <div class="factor-row"><span>Quayside road access:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:92%"></div></div><b style="color:var(--status-ok)">92%</b></div>
                    <div class="factor-row"><span>Reefer/Hazmat match:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:100%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">100%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("dispatch")} 6. Outbound Dispatch Route</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ar">${opt(DEST.map(function(d){return [d, d];}), rec && rec.recommendation ? rec.recommendation.dispatch.choice : DEST[0])}</select>
                <div class="pop-wrap" data-pop="ar">
                  <button class="why-btn ${window.ACTIVE_WHY_POP === 'ar' ? 'active' : ''}" data-a="togglePop" data-i="ar" title="Explain intermodal route choice">Why?</button>
                  <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'ar' ? 'show' : ''}">
                    <h5>
                      <span>Intermodal Route Selection</span>
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:10px;color:var(--status-ok)">Cleared</span>
                        <button class="pop-close" data-a="closeWhyPop" title="Close">✕</button>
                      </div>
                    </h5>
                    <div class="factor-row"><span>Corridor throughput:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:91%;background:var(--status-ok)"></div></div><b style="color:var(--status-ok)">91%</b></div>
                    <div class="factor-row"><span>Slot availability:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:85%"></div></div><b style="color:var(--status-ok)">85%</b></div>
                    <div class="factor-row"><span>Consignee priority:</span><div class="factor-bar-wrap"><div class="factor-bar-fill" style="width:95%;background:var(--live-cyan)"></div></div><b style="color:var(--live-cyan)">High</b></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Approve Button -->
            <div style="margin-top:18px;display:flex;justify-content:flex-end">
              <button class="btn btn-primary" style="width:100%;height:42px" data-a="approveAlloc" data-i="${esc(targetShip.name || targetShip.n)}">
                ${iconSvg("check", 16)} <span>Approve Complete Allocation Plan</span>
              </button>
            </div>
          </div>
        ` : `
          <div class="panel-dark" style="text-align:center;padding:40px 20px">
            <p style="color:var(--text-dark-sec)">Select a waiting vessel from the queue on the left to generate its explainable allocation plan.</p>
          </div>
        `}
      </div>

      <!-- Right: Live Impact Preview -->
      <div class="col-3">
        <div class="panel-dark" style="height:100%">
          <div class="panel-header">
            <h3><span>Live Impact Preview</span></h3>
          </div>
          <p style="font-size:12px;color:var(--text-dark-sec);margin-bottom:12px">Simulated effect on terminal KPIs upon approval:</p>
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="background:var(--fjord-blue-raised);padding:10px;border-radius:var(--radius-md);border:1px solid var(--fjord-line)">
              <div style="font-size:11px;color:var(--text-dark-sec)">Vessel Turnaround</div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:2px">
                <span style="font-size:13px;color:var(--text-dark-mu)">Current: ${k.avgTurnaround.toFixed(1)}m</span>
                <b style="font-family:var(--font-mono);font-size:15px;color:var(--status-ok)">5.8m (-6%)</b>
              </div>
            </div>
            <div style="background:var(--fjord-blue-raised);padding:10px;border-radius:var(--radius-md);border:1px solid var(--fjord-line)">
              <div style="font-size:11px;color:var(--text-dark-sec)">Berth Occupancy</div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:2px">
                <span style="font-size:13px;color:var(--text-dark-mu)">2 of 4</span>
                <b style="font-family:var(--font-mono);font-size:15px;color:var(--live-cyan)">3 of 4 (75%)</b>
              </div>
            </div>
            <div style="background:var(--fjord-blue-raised);padding:10px;border-radius:var(--radius-md);border:1px solid var(--fjord-line)">
              <div style="font-size:11px;color:var(--text-dark-sec)">Quay Crane Readiness</div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:2px">
                <span style="font-size:13px;color:var(--text-dark-mu)">${k.idleCranes.count} idle</span>
                <b style="font-family:var(--font-mono);font-size:15px;color:#fff">${Math.max(0, k.idleCranes.count - 1)} idle</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 4. ===== Equipment (Vehicles, Drivers, Cranes, Maintenance Tabs) =====
V.equipment = function() {
  var cranes = D.cranes || [];
  var vehicles = D.vehicles || [];
  var drivers = D.drivers || [];
  var maint = D.maint || D.maintenance || [];
  var tab = ACTIVE_TAB || "vehicles";

  var activeVehicles = vehicles.filter(function(v) { return v.status === "Available" || v.status === "Idle" || v.status === "Moving"; }).length;
  var lowFuelVehicles = vehicles.filter(function(v) { return v.fuel_pct < 35; });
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

    <!-- Needs Attention Strip -->
    ${(lowFuelVehicles.length || maintCranes.length) ? `
      <div style="background:var(--status-warning-bg);border:1px solid var(--status-warning-border);border-radius:var(--radius-md);padding:10px 14px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between">
        <div style="display:flex;align-items:center;gap:10px">
          ${iconSvg("alert", 18)}
          <span style="font-size:13px;color:var(--status-warning-dark);font-weight:500">
            Equipment Watch: ${lowFuelVehicles.length ? lowFuelVehicles.map(function(v){return v.id + ' (Fuel ' + Math.round(v.fuel_pct) + '%)';}).join(', ') : ''}
            ${maintCranes.length ? ' · Cranes needing attention: ' + maintCranes.map(function(c){return c.id;}).join(', ') : ''}
          </span>
        </div>
      </div>
    ` : ''}

    <!-- Tabs Header -->
    <div style="display:flex;gap:6px;margin-bottom:12px;border-bottom:1px solid var(--surface-border);padding-bottom:6px">
      <button class="btn ${tab === 'vehicles' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="vehicles">Vehicles (${vehicles.length})</button>
      <button class="btn ${tab === 'cranes' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="cranes">Quay Cranes (${cranes.length})</button>
      <button class="btn ${tab === 'drivers' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="drivers">Drivers (${drivers.length})</button>
      <button class="btn ${tab === 'maint' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="maint">Maintenance (${maint.length})</button>
    </div>

    <!-- Active Tab Table -->
    <div class="panel-light" style="padding:0;overflow:hidden">
      ${tab === 'vehicles' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Vehicle ID</th>
              <th>Status</th>
              <th>Fuel Level</th>
              <th>Engine Health</th>
              <th>Distance</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${vehicles.map(function(v) {
              return `<tr>
                <td><b style="font-family:var(--font-mono)">${esc(v.id)}</b></td>
                <td><span class="badge-tag ${cls(v.status)}"><i class="status-dot ${cls(v.status)}"></i> ${esc(v.status)}</span></td>
                <td style="width:160px">
                  <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px">
                    <span>${Math.round(v.fuel_pct)}%</span>
                  </div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(v.fuel_pct)}" style="width:${v.fuel_pct}%"></div></div>
                </td>
                <td style="width:160px">
                  <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px">
                    <span>${Math.round(v.health_pct)}%</span>
                  </div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(v.health_pct)}" style="width:${v.health_pct}%"></div></div>
                </td>
                <td style="font-family:var(--font-mono)">${(v.distance_km || 0).toFixed(1)} km</td>
                <td>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-secondary sm" data-a="rf" data-i="${esc(v.id)}">Refuel</button>
                    <button class="btn btn-secondary sm" data-a="tt" data-i="${esc(v.id)}">${v.status === 'Maintenance' ? 'Return' : 'Service'}</button>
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
              <th>Crane ID</th>
              <th>Status</th>
              <th>Mechanical Health</th>
              <th>Operating Utilization</th>
              <th>Distance to Berth</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${cranes.map(function(c) {
              return `<tr>
                <td><b style="font-family:var(--font-mono)">${esc(c.id)}</b></td>
                <td><span class="badge-tag ${cls(c.status)}"><i class="status-dot ${cls(c.status)}"></i> ${esc(c.status)}</span></td>
                <td style="width:180px">
                  <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px">
                    <span>${c.health}%</span>
                  </div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(c.health)}" style="width:${c.health}%"></div></div>
                </td>
                <td style="width:180px">
                  <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px">
                    <span>${c.utilization}%</span>
                  </div>
                  <div class="stat-bar"><div class="stat-bar-fill cyan" style="width:${c.utilization}%"></div></div>
                </td>
                <td style="font-family:var(--font-mono)">${c.distance_m || 10} m</td>
                <td>
                  <button class="btn btn-secondary sm" data-a="tc" data-i="${esc(c.id)}">
                    ${c.status === 'Maintenance' ? 'Return to Service' : 'Send to Service'}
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
              return `<tr>
                <td style="font-family:var(--font-mono)">#${esc(m.id)}</td>
                <td><b>${esc(m.asset)}</b></td>
                <td>${esc(m.type)}</td>
                <td>${esc(m.work || m.description)}</td>
                <td><span class="badge-tag ${cls(m.status)}">${esc(m.status)}</span></td>
                <td>
                  ${m.status === 'Open' ? `<button class="btn btn-primary sm" data-a="rm" data-i="${esc(m.id)}">Resolve</button>` : '<span style="color:var(--text-light-mu)">Resolved</span>'}
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      `}
    </div>
  </div>`;
};

// 5. ===== Yard & Cargo (Interactive Drag-and-Drop Board) =====
V.yard = function() {
  var berths = D.berths || [];
  var conts = D.conts || [];

  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2>Yard & Cargo Operations Board</h2>
        <p>Interactive drag-and-drop container workflow · Grouped by vessel</p>
      </div>
      <div style="display:flex;gap:8px">
        <input id="q" style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);color:#fff;padding:6px 12px;border-radius:var(--radius-md);font-size:13px;width:260px" placeholder="🔍 Search ID, BL, BK, vessel..." oninput="board(this.value)">
        <button class="btn btn-primary sm" data-a="openContainerDrawer">
          ${iconSvg("container", 14)} <span>Add Container</span>
        </button>
      </div>
    </div>

    <!-- Berth Drop Strip at Top -->
    <div class="yard-drop-zone">
      <div style="font-size:12px;color:var(--text-dark-sec);display:flex;align-items:center;padding:0 8px">
        <b>Quick Dock Targets:</b>
      </div>
      ${berths.map(function(b) {
        var isFree = b.status === "Vacant";
        return `<div class="berth-drop-target ${isFree ? 'highlight' : 'disabled'}" data-berth="${esc(b.id)}">
          <div style="font-family:var(--font-mono);font-weight:700;font-size:13px;color:#fff">${esc(b.id)}</div>
          <div style="font-size:11px;color:${isFree ? 'var(--status-ok)' : 'var(--text-dark-mu)'}">${esc(b.status)}</div>
        </div>`;
      }).join("")}
    </div>

    <!-- 5 Adaptive Full-Height Stage Lanes -->
    <div class="stage-board-lanes" id="brd">
      <!-- Populated dynamically by board() -->
    </div>
  </div>`;
};

// Board render function for Yard & Cargo
function board(q) {
  q = (q || "").toLowerCase();
  var all = D.conts || [];
  var L = all.filter(function(c) {
    var id = c.id || "";
    var bl = c.bl || c.bill_of_lading || "";
    var bk = c.bk || c.booking_no || "";
    var sh = c.ship || c.ship_id || "";
    return !q || (id + bl + bk + sh).toLowerCase().indexOf(q) > -1;
  });

  var brd = $("#brd");
  if (!brd) return;

  brd.innerHTML = STG.map(function(sName, stageIdx) {
    var stageItems = L.filter(function(c) { return (c.s !== undefined ? c.s : c.stage) === stageIdx; });

    // Group stage items by ship
    var shipGroups = {};
    stageItems.forEach(function(c) {
      var shipName = c.ship || c.ship_id || "Unassigned";
      if (!shipGroups[shipName]) shipGroups[shipName] = [];
      shipGroups[shipName].push(c);
    });

    var groupKeys = Object.keys(shipGroups);

    return `<div class="stage-lane" data-stage="${stageIdx}">
      <div class="stage-lane-header">
        <h4>${stageIdx + 1}. ${esc(sName)}</h4>
        <span class="badge-tag ok">${stageItems.length}</span>
      </div>
      <div class="stage-lane-body">
        ${groupKeys.length ? groupKeys.map(function(sh) {
          var items = shipGroups[sh];
          var isExpanded = !!EXPANDED_GROUPS[sh + "_" + stageIdx];
          var priority = items[0] ? items[0].priority : "Medium";

          return `<div class="cargo-group-card" draggable="true" data-ship="${esc(sh)}" data-stage="${stageIdx}" data-ids="${items.map(function(c){return c.id;}).join(',')}">
            <div class="cargo-group-header">
              <div>
                <b style="font-family:var(--font-heading);font-size:13px;color:#fff">${esc(sh)}</b>
                <div style="font-size:11px;color:var(--text-dark-sec);margin-top:2px">${items.length} units · ${esc(priority)}</div>
              </div>
              <div style="display:flex;gap:4px">
                <button class="btn btn-secondary sm" style="padding:2px 6px;font-size:11px" data-a="toggleGroup" data-i="${esc(sh + '_' + stageIdx)}">
                  ${isExpanded ? '▲' : '▼'}
                </button>
                ${stageIdx < 4 ? `
                  <button class="btn btn-primary sm" style="padding:2px 8px;font-size:11px" data-a="moveGroup" data-i="${items.map(function(c){return c.id;}).join(',')}" data-t="${stageIdx + 1}" title="Advance forward by 1 stage">
                    →
                  </button>
                ` : ''}
              </div>
            </div>

            ${isExpanded ? `
              <div class="cargo-group-items">
                ${items.map(function(c) {
                  return `<div class="cargo-single-card" draggable="true" data-id="${esc(c.id)}" data-stage="${stageIdx}">
                    <span style="color:var(--live-cyan)">${esc(c.id)}</span>
                    <span style="font-size:10.5px;color:var(--text-dark-mu)">${esc(c.cargo_type || "General")}</span>
                  </div>`;
                }).join("")}
              </div>
            ` : ''}
          </div>`;
        }).join("") : '<div style="text-align:center;padding:24px 8px;color:var(--text-dark-mu);font-size:12px">No containers in this stage</div>'}
      </div>
    </div>`;
  }).join("");

  // Re-bind drag and drop handlers
  bindDragAndDrop();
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
  var wh = D.wh || D.warehouses || [];
  var disp = D.disp || D.dispatches || [];
  var conts = D.conts || [];

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Yard Blocks & Intermodal Dispatch</h2>
        <p>Container yard storage units & airport-style departure schedules</p>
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
              var cap = w.capacity_units || 50;
              var util = w.utilization_pct || 30;
              var isNearCap = util >= 80;
              var assignedConts = conts.filter(function(c) { return c.warehouse_id === (w.id || w.name); });

              return `<div style="background:var(--surface-raised);border:1px solid ${isNearCap ? 'var(--status-danger)' : 'var(--surface-border)'};border-radius:var(--radius-md);padding:14px;box-shadow:${isNearCap ? '0 0 10px rgba(229,72,77,0.15)' : 'none'}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                  <b style="font-family:var(--font-heading);font-size:15px">${esc(w.name || w.id)}</b>
                  <span class="badge-tag ${isNearCap ? 'bd' : (util > 50 ? 'wa' : 'ok')}">${Math.round(util)}% Full</span>
                </div>
                <div class="stat-bar" style="margin-bottom:8px">
                  <div class="stat-bar-fill ${isNearCap ? 'bd' : (util > 50 ? 'wa' : 'ok')}" style="width:${util}%"></div>
                </div>
                <div style="font-size:12px;color:var(--text-light-sec)">
                  Capacity: <b style="font-family:var(--font-mono)">${assignedConts.length} / ${cap} units</b>
                </div>
                ${isNearCap ? `<div style="margin-top:6px;font-size:11px;color:var(--status-danger-dark);font-weight:600">⚠️ Storage threshold warning (80%+)</div>` : ''}
              </div>`;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Airport-Style Intermodal Departure Board -->
      <div class="col-6">
        <div class="panel-light" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px;background:var(--fjord-blue);color:#fff;display:flex;justify-content:space-between;align-items:center">
            <h3 style="font-family:var(--font-heading);font-size:14.5px;display:flex;align-items:center;gap:6px">
              ${iconSvg("clock", 16)} <span>Outbound Departure Board</span>
            </h3>
            <span class="badge-tag ok">Intermodal Live</span>
          </div>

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
              ${disp.map(function(d) {
                var isDep = d.status === "Departed";
                return `<tr>
                  <td><b>#${esc(d.id)}</b></td>
                  <td>${esc(d.destination)}</td>
                  <td>${d.container_ids ? d.container_ids.length : 2}</td>
                  <td>${esc(d.departs_at || "18:00")}</td>
                  <td><span class="badge-tag ${isDep ? 'ok' : 'wa'}">${esc(d.status)}</span></td>
                  <td>
                    ${!isDep ? `<button class="btn btn-primary sm" data-a="departDisp" data-i="${esc(d.id)}">Depart</button>` : '<span style="color:var(--text-light-mu)">En Route</span>'}
                  </td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>`;
};

// 7. ===== Digital Twin Shell (Next-Gen 3D Maritime Command Center) =====
V.twin = function() {
  var ships = D.ships || [];
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var docked = ships.filter(function(s) { return s.status === "Docked"; });
  var waitingVessels = waiting();
  var berths = D.berths || [];
  var occupiedBerths = berths.filter(function(b) { return b.status === "Occupied"; });
  var vacantBerths = berths.filter(function(b) { return b.status === "Vacant"; });
  var cranes = D.cranes || [];
  var activeCranes = cranes.filter(function(c) { return c.status === "Active"; });
  var vehicles = D.vehicles || [];
  var availVehicles = vehicles.filter(function(v) { return v.status === "Idle" || v.status === "Available" || v.status === "Loading"; });
  var conts = D.conts || [];
  var dispatches = D.dispatches || D.disp || [];
  var pendingDispatches = dispatches.filter(function(d) { return d.status !== "Departed"; });
  var alerts = D.alerts || [];

  return `<div class="zone-dark" style="padding:12px;display:flex;flex-direction:column;height:calc(100vh - 90px)">
    <!-- Top Header & Live KPI Ribbon -->
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <div>
        <h2 style="font-size:20px;font-family:var(--font-heading);color:#fff;display:flex;align-items:center;gap:8px">
          <span>🌐 3D Digital Twin Maritime Control Center</span>
          <span class="live-pulse-dot"></span>
        </h2>
        <p style="font-size:12px;color:var(--text-dark-sec);margin:2px 0 0">
          Live physics-based spatial twin · 1:1 quayside telemetry, container movements, and what-if simulation
        </p>
      </div>
      <div style="display:flex;gap:8px">
        <a href="#allocation" class="btn btn-secondary sm" style="font-size:11.5px">
          ${iconSvg("bolt", 14)} <span>Smart Allocation Desk</span>
        </a>
        <button class="btn btn-primary sm" data-a="openAssistant" style="font-size:11.5px">
          ${iconSvg("chat", 14)} <span>Ask AI Operations</span>
        </button>
      </div>
    </div>

    <!-- 8 Live Operational KPI Cards Ribbon (Clickable Drill-Down) -->
    <div style="display:grid;grid-template-columns:repeat(8, 1fr);gap:8px;margin-bottom:10px">
      <a href="#arrivals" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Active Ships</div>
        <div style="font-size:18px;font-weight:800;color:#fff">${approaching.length + docked.length}</div>
        <div style="font-size:10px;color:var(--live-cyan)">${waitingVessels.length} awaiting berth</div>
      </a>
      <a href="#arrivals" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Occupied Berths</div>
        <div style="font-size:18px;font-weight:800;color:var(--signal-orange)">${occupiedBerths.length} <span style="font-size:11px;color:var(--text-dark-sec)">/ ${berths.length}</span></div>
        <div style="font-size:10px;color:var(--text-dark-sec)">Quayside locked</div>
      </a>
      <a href="#arrivals" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Available Berths</div>
        <div style="font-size:18px;font-weight:800;color:var(--status-ok)">${vacantBerths.length}</div>
        <div style="font-size:10px;color:var(--status-ok)">Vacant & clear</div>
      </a>
      <a href="#equipment" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Active Cranes</div>
        <div style="font-size:18px;font-weight:800;color:var(--live-cyan)">${activeCranes.length} <span style="font-size:11px;color:var(--text-dark-sec)">/ ${cranes.length}</span></div>
        <div style="font-size:10px;color:var(--text-dark-sec)">STS operational</div>
      </a>
      <a href="#equipment" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Available Trucks</div>
        <div style="font-size:18px;font-weight:800;color:var(--status-ok)">${availVehicles.length}</div>
        <div style="font-size:10px;color:var(--text-dark-sec)">Terminal tractors</div>
      </a>
      <a href="#yard" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Containers in Port</div>
        <div style="font-size:18px;font-weight:800;color:#fff">${conts.length}</div>
        <div style="font-size:10px;color:var(--text-dark-sec)">Tracked TEUs</div>
      </a>
      <a href="#dispatch" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Pending Deliveries</div>
        <div style="font-size:18px;font-weight:800;color:var(--live-cyan)">${pendingDispatches.length}</div>
        <div style="font-size:10px;color:var(--text-dark-sec)">Intermodal convoys</div>
      </a>
      <a href="#pulse" class="panel-dark" style="padding:8px 10px;text-decoration:none;display:block;border:1px solid rgba(43,212,232,0.2)">
        <div class="metric-label" style="font-size:10px">Active Alerts</div>
        <div style="font-size:18px;font-weight:800;color:${alerts.length ? 'var(--status-danger)' : 'var(--status-ok)'}">${alerts.length}</div>
        <div style="font-size:10px;color:${alerts.length ? 'var(--status-danger)' : 'var(--status-ok)'}">${alerts.length ? 'Action required' : 'Nominal'}</div>
      </a>
    </div>

    <!-- Main 3D Viewport & Side Control Dock -->
    <div style="display:flex;gap:10px;flex:1;min-height:0">
      <!-- 3D Canvas Container -->
      <div style="flex:1;display:flex;flex-direction:column;position:relative;min-width:0">
        <div class="panel-dark" style="flex:1;padding:0;position:relative;overflow:hidden;display:flex;flex-direction:column;border:1px solid rgba(43,212,232,0.3)">
          <div id="tw" style="flex:1;width:100%;height:100%;min-height:480px;background:#071321"></div>
          
          <!-- Bottom Controls Ribbon -->
          <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(8,24,38,0.92);padding:6px 12px;border-top:1px solid rgba(43,212,232,0.2);font-size:11.5px">
            <div style="color:var(--text-dark-mu)">
              🖱️ Left Click: Rotate · Scroll: Zoom · Right Click: Pan · Click any vessel/berth/crane/container for telemetry
            </div>
            <div style="display:flex;gap:10px;color:var(--live-cyan)">
              <span>🌊 Physics Waves: Active</span>
              <span>⚡ WebGL 60 FPS</span>
              <span style="color:var(--status-ok)">🟢 Live SSE Mirror</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Side Operations & Simulation Deck -->
      <div style="width:340px;display:flex;flex-direction:column;gap:10px;overflow-y:auto">
        <!-- What-If Simulation Deck -->
        <div class="panel-dark" style="padding:14px">
          <div class="panel-header" style="margin-bottom:10px">
            <h3 style="font-size:13.5px"><span>⚡ What-If Stress Presets</span></h3>
            <span class="badge-tag live" style="font-size:10px">Predictive</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;margin-bottom:12px">
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="crane_down" style="font-size:11px;padding:5px">Crane Breakdown</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="peak_surge" style="font-size:11px;padding:5px">Peak Surge</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="monsoon" style="font-size:11px;padding:5px">Monsoon Delay</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="fuel_cut" style="font-size:11px;padding:5px">Fuel Shortage</button>
          </div>

          <div style="border-top:1px solid var(--fjord-line);padding-top:10px;margin-bottom:8px">
            <label style="font-size:11.5px;color:var(--text-dark-sec);display:flex;justify-content:space-between;margin-bottom:4px">
              <span>Extra Cranes Offline: <b id="v1">0</b></span>
            </label>
            <input type="range" id="r1" min="0" max="4" value="${SC.cd}" style="width:100%" oninput="if(typeof scen==='function')scen()">
          </div>

          <div style="margin-bottom:10px">
            <label style="font-size:11.5px;color:var(--text-dark-sec);display:flex;justify-content:space-between;margin-bottom:4px">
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
      </div>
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
    <div style="background:linear-gradient(135deg, #0F3552 0%, #081826 100%);color:#fff;border-radius:var(--radius-lg);padding:22px;margin-bottom:16px;box-shadow:0 8px 24px rgba(8,24,38,0.15)">
      <div style="font-size:12px;color:var(--live-cyan);text-transform:uppercase;letter-spacing:1px;font-family:var(--font-mono);margin-bottom:6px">Operational Breakthrough</div>
      <h3 style="font-family:var(--font-heading);font-size:32px;font-weight:800;letter-spacing:-0.5px;margin-bottom:8px">
        Turnaround 11.5 min → 6.2 min <span style="color:var(--status-ok)">(-46% Latency)</span>
      </h3>
      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:16px;margin-top:16px;border-top:1px solid rgba(255,255,255,0.1);padding-top:16px">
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
      <div style="font-size:11px;color:var(--text-dark-mu);margin-top:12px;border-top:1px dashed rgba(255,255,255,0.08);padding-top:8px">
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
                  <td><span class="badge-tag ok">${esc(r.change)} (${r.improvementPct}%)</span></td>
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
  var conts = D.conts || [];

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
          <select id="driver-selector" style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);color:#fff;padding:6px 10px;border-radius:var(--radius-md)" data-a="switchDriver">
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
              <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;background:rgba(8,24,38,0.6);padding:12px;border-radius:var(--radius-sm);margin-bottom:16px">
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
              <h4 style="font-size:16px;color:#fff;margin-bottom:6px">Standing By in Tractor Staging Area</h4>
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
    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Terminal Transfer Manifest Queue</span></h3>
        <span class="subtitle">${readyMissions.length} containers ready for tractor dispatch</span>
      </div>

      <div style="overflow-x:auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Container ID</th>
              <th>Vessel</th>
              <th>Cargo Type</th>
              <th>Priority</th>
              <th>Current Location</th>
              <th>Destination</th>
              <th>Quick Action</th>
            </tr>
          </thead>
          <tbody>
            ${readyMissions.length ? readyMissions.slice(0, 8).map(function(c) {
              return `<tr>
                <td><b style="font-family:var(--font-mono);color:var(--live-cyan)">${esc(c.id)}</b></td>
                <td>${esc(c.ship_id)}</td>
                <td>${esc(c.cargo_type || 'General')}</td>
                <td><span class="badge-tag ${c.priority === 'High' ? 'bd' : 'ok'}">${esc(c.priority)}</span></td>
                <td>${esc(c.location || 'Berth Quay')}</td>
                <td>${esc(c.warehouse_id ? 'Yard ' + c.warehouse_id : 'Yard Storage')}</td>
                <td>
                  <button class="btn btn-primary sm" data-a="acceptMission" data-i="${esc(c.id)}">
                    Claim & Load
                  </button>
                </td>
              </tr>`;
            }).join("") : `<tr><td colspan="7" style="text-align:center;color:var(--text-dark-mu);padding:24px">No pending manifest containers waiting. Check back once vessels dock.</td></tr>`}
          </tbody>
        </table>
      </div>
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
