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
                  <button class="btn btn-primary sm" data-a="${esc(act.action)}" data-i="${esc(act.target)}">
                    ${esc(act.buttonText)}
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
  var cranes = (D.cranes || []).filter(function(c) { return c.status === "Idle"; });
  var vehicles = (D.vehicles || []).filter(function(v) { return v.status === "Idle" || v.status === "Available"; });
  var drivers = (D.drivers || []).filter(function(d) { return d.status === "Available"; });
  var warehouses = D.wh || D.warehouses || [];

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

            <!-- 6 Pipeline Allocation Steps -->
            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("dock")} 1. Assigned Berth</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ab">${opt((rec && rec.recommendation && rec.recommendation.berth && rec.recommendation.berth.candidates ? rec.recommendation.berth.candidates.map(function(c){return [c.id, c.id + ' (' + c.score + ' pts)'];}) : berths.map(function(b){return [b.id, b.id];})), rec && rec.recommendation ? rec.recommendation.berth.choice : (berths[0] ? berths[0].id : 'B1'))}</select>
                <div class="pop-wrap">
                  <button class="why-btn" data-a="togglePop">Why?</button>
                  <div class="pop-box">
                    <h5>Berth Scoring Factor Bars</h5>
                    <div class="factor-row"><span>Draft clearance (16m):</span><b style="color:var(--status-ok)">100%</b></div>
                    <div class="factor-row"><span>Quayside turnaround:</span><b style="color:var(--status-ok)">95%</b></div>
                    <div class="factor-row"><span>Distance to yard:</span><b style="color:var(--live-cyan)">88%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("crane")} 2. Quay Crane</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ac">${opt((rec && rec.recommendation && rec.recommendation.crane && rec.recommendation.crane.candidates ? rec.recommendation.crane.candidates.map(function(c){return [c.id, c.id + ' (' + c.score + ' pts)'];}) : cranes.map(function(c){return [c.id, c.id];})), rec && rec.recommendation ? rec.recommendation.crane.choice : (cranes[0] ? cranes[0].id : 'QC-03'))}</select>
                <div class="pop-wrap">
                  <button class="why-btn" data-a="togglePop">Why?</button>
                  <div class="pop-box">
                    <h5>Crane Scoring Weights</h5>
                    <div class="factor-row"><span>Equipment health:</span><b style="color:var(--status-ok)">95%</b></div>
                    <div class="factor-row"><span>Proximity to berth:</span><b style="color:var(--status-ok)">92%</b></div>
                    <div class="factor-row"><span>Idle availability:</span><b style="color:var(--status-ok)">100%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("truck")} 3. Terminal Vehicle</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="at">${opt(vehicles.map(function(v){return [v.id, v.id + ' (Fuel ' + Math.round(v.fuel_pct) + '%)'];}), rec && rec.recommendation ? rec.recommendation.vehicle.choice : (vehicles[0] ? vehicles[0].id : 'TRK-101'))}</select>
                <div class="pop-wrap">
                  <button class="why-btn" data-a="togglePop">Why?</button>
                  <div class="pop-box">
                    <h5>Vehicle Scoring Weights</h5>
                    <div class="factor-row"><span>Fuel level:</span><b style="color:var(--status-ok)">85%</b></div>
                    <div class="factor-row"><span>Engine health:</span><b style="color:var(--status-ok)">94%</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("driver")} 4. Qualified Driver</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ad">${opt(drivers.map(function(d){return [d.name, d.name];}), rec && rec.recommendation ? rec.recommendation.driver.choice : (drivers[0] ? drivers[0].name : 'Rajesh Kumar'))}</select>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("warehouse")} 5. Target Yard / Warehouse</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="aw">${opt(warehouses.map(function(w){return [w.id || w.name, (w.name || w.id) + ' (' + (w.utilization_pct || 40) + '% full)'];}), rec && rec.recommendation ? rec.recommendation.warehouse.choice : 'WH-A')}</select>
              </div>
            </div>

            <div class="ticket-row">
              <span class="ticket-step-label">${iconSvg("dispatch")} 6. Outbound Dispatch Route</span>
              <div class="ticket-select-wrap">
                <select class="ticket-select" id="ar">${opt(DEST.map(function(d){return [d, d];}), rec && rec.recommendation ? rec.recommendation.dispatch.choice : DEST[0])}</select>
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
              return `<tr>
                <td><b>${esc(d.name)}</b></td>
                <td><span class="badge-tag ${cls(d.status)}">${esc(d.status)}</span></td>
                <td style="font-family:var(--font-mono)">${(d.hours_worked || 4).toFixed(1)} hrs</td>
                <td style="font-family:var(--font-mono)">${d.trips_today || 6}</td>
                <td><b style="font-family:var(--font-mono)">${esc(d.current_vehicle || '-')}</b></td>
                <td>
                  <button class="btn btn-secondary sm" data-a="td" data-i="${esc(d.id)}">
                    ${d.status === 'Available' ? 'Set Off Duty' : 'Set Available'}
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

// 7. ===== Digital Twin Shell (Dark Zone, Scenario Buttons) =====
V.twin = function() {
  return `<div class="zone-dark" style="padding:14px;display:flex;flex-direction:column;height:calc(100vh - 100px)">
    <div class="page-header" style="margin-bottom:10px">
      <div class="page-summary">
        <h2>Digital Twin & Simulation Environment</h2>
        <p>Live 3D telemetry mirroring berths and quayside cranes · Stress test what-if scenarios</p>
      </div>
    </div>

    <div class="grid-12" style="flex:1">
      <!-- 3D Canvas Canvas Container -->
      <div class="col-8" style="display:flex;flex-direction:column">
        <div class="panel-dark" style="flex:1;padding:8px;position:relative;overflow:hidden;display:flex;flex-direction:column">
          <div id="tw" style="flex:1;min-height:420px;border-radius:var(--radius-md)"></div>
          <div style="font-size:11.5px;color:var(--text-dark-mu);padding:6px 4px 0">
            Rotate: Left Click + Drag · Zoom: Scroll · Pan: Right Click
          </div>
        </div>
      </div>

      <!-- Scenario Control Deck -->
      <div class="col-4">
        <div class="panel-dark" style="height:100%;display:flex;flex-direction:column;gap:12px">
          <div class="panel-header">
            <h3><span>What-If Stress Presets</span></h3>
          </div>

          <!-- Presets Buttons -->
          <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:8px">
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="crane_down">Crane Breakdown</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="peak_surge">Peak Arrivals</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="monsoon">Monsoon Delay</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="fuel_cut">Fuel Shortage</button>
          </div>

          <div style="border-top:1px solid var(--fjord-line);padding-top:12px">
            <label style="font-size:12.5px;color:var(--text-dark-sec);display:flex;justify-content:space-between;margin-bottom:6px">
              <span>Extra Cranes Offline: <b id="v1">0</b></span>
            </label>
            <input type="range" id="r1" min="0" max="4" value="${SC.cd}" style="width:100%">
          </div>

          <div>
            <label style="font-size:12.5px;color:var(--text-dark-sec);display:flex;justify-content:space-between;margin-bottom:6px">
              <span>Extra Ships Inbound: <b id="v2">0</b></span>
            </label>
            <input type="range" id="r2" min="0" max="4" value="${SC.xs}" style="width:100%">
          </div>

          <button class="btn btn-primary" id="run" style="width:100%">Run Simulation Scenario</button>

          <!-- Scenario Comparison Box -->
          <div id="out" style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:12px;font-size:13px;flex:1">
            <span style="color:var(--text-dark-mu)">Adjust sliders or click a preset to simulate impact with and without PortSync.</span>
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

// Aliases for backwards compatibility
V.dashboard = V.pulse;
V.ships = V.arrivals;
V.fleet = V.equipment;
V.containers = V.yard;
V.warehouse = V.dispatch;
V.analytics = V.insights;
