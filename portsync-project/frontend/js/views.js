/* ===== Views (v2 cleaned and structured) ===== */
var V = {},
  T = {
    dashboard: "Operations dashboard",
    ships: "Ships and docks",
    allocation: "Smart allocation",
    fleet: "Fleet, drivers and equipment",
    containers: "Container logistics",
    warehouse: "Warehouse and dispatch",
    twin: "Digital twin",
    analytics: "Analytics and sustainability"
  };

function waiting() {
  return (D.ships || []).filter(function(s) {
    return s.st === "Approaching" || s.st === "Waiting approval" || s.status === "Approaching" || s.status === "Waiting approval";
  });
}

// ===== 1. Operations Dashboard =====
V.dashboard = function() {
  var k = D.kpis || {
    portHealthScore: 70,
    healthBand: "Watch",
    dockOccupancy: { percent: 50, occupied: 2, total: 4 },
    avgTurnaround: 6.2,
    fleetAvailability: { percent: 75, available: 6, total: 8 },
    idleCranes: { count: 2, total: 6 },
    pipelineCounts: [0, 0, 0, 0, 0],
    trend: ST.trend,
    berthWindows: {}
  };

  var band = healthBand(k.portHealthScore);
  var actions = D.actions || [];
  var trend = k.trend && k.trend.length ? k.trend : [6.5, 6.4, 6.3, 6.2, 6.1];

  // SVG Trend Chart math
  var minVal = Math.min.apply(null, trend) - 0.5;
  var maxVal = Math.max.apply(null, trend) + 0.5;
  var range = Math.max(1, maxVal - minVal);
  var w = 340, h = 90, pad = 24;
  var pts = trend.map(function(v, i) {
    var x = pad + (i / Math.max(1, trend.length - 1)) * (w - pad * 2);
    var y = h - 16 - ((v - minVal) / range) * (h - 28);
    return { x: x.toFixed(1), y: y.toFixed(1), val: v.toFixed(1), idx: i };
  });
  var polyPts = pts.map(function(p) { return p.x + "," + p.y; }).join(" ");
  var lastPt = pts[pts.length - 1] || { x: w - pad, y: h / 2, val: k.avgTurnaround.toFixed(1) };

  return `<p style="color:var(--mu);margin:0 0 12px;font-size:13px">Executive overview: real-time port health, urgent operational actions, and vessel dwell windows.</p>
  
  <div class="g g5">
    <div class="card kpi"><small>Port health score</small><b id="hl">${k.portHealthScore}</b><span class="p ${band.cls}">${band.band}</span></div>
    <div class="card kpi"><small>Dock occupancy</small><b>${k.dockOccupancy.percent}%</b><span>${k.dockOccupancy.occupied} of ${k.dockOccupancy.total} berths</span></div>
    <div class="card kpi"><small>Avg turnaround</small><b>${k.avgTurnaround.toFixed(1)} min</b><span>Target 5 to 7 min</span></div>
    <div class="card kpi"><small>Fleet availability</small><b>${k.fleetAvailability.percent}%</b><span>${k.fleetAvailability.available} of ${k.fleetAvailability.total} active</span></div>
    <div class="card kpi"><small>Idle cranes</small><b>${k.idleCranes.count}</b><span>Of ${k.idleCranes.total} total</span></div>
  </div>

  <div class="g gm">
    <!-- Needs your action card -->
    <div class="card dk">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <h2 style="margin:0">Needs your action (${actions.length})</h2>
        <small style="opacity:.8">Ranked by urgency</small>
      </div>
      ${actions.length ? actions.map(function(a) {
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.1);gap:8px">
          <div>
            <b>${esc(a.title)}</b> ${pill(a.category, a.severity)}
            <small style="display:block;opacity:.8">${esc(a.detail)}</small>
          </div>
          <button class="btn dkb sm" data-a="${esc(a.actionType)}" data-i="${esc(a.actionTarget)}">${esc(a.actionLabel)}</button>
        </div>`;
      }).join("") : '<p style="margin:0;opacity:.85">No pending triage actions. Port flow is optimal.</p>'}
    </div>

    <!-- Compact read-only berth strip with dwell timer -->
    <div class="card">
      <h2 style="margin-bottom:8px">Berth window status (5-7 min target)</h2>
      ${(D.berths || []).map(function(b) {
        var shipText = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "Vacant");
        var win = (k.berthWindows && k.berthWindows[b.id]) || { dwell_seconds: b.dwell_seconds || 0, window_state: b.window_state };
        var statePill = win.window_state ? pill(win.window_state.replace('_', ' '), cls(win.window_state)) : pill(b.st || b.status, cls(b.st || b.status));
        var dwellText = b.status === "Occupied" ? formatDwell(win.dwell_seconds) : "-";
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--ln)">
          <div>
            <b>Berth ${esc(b.id)}</b>: ${esc(shipText)}
            ${b.status === "Occupied" ? `<small style="display:block;color:var(--mu)">Dwell: <span class="dwell-node" data-berth="${esc(b.id)}">${dwellText}</span></small>` : ""}
          </div>
          <div>${statePill}</div>
        </div>`;
      }).join("")}
    </div>
  </div>

  <div class="g g2">
    <!-- Working Turnaround Trend Line Chart -->
    <div class="card chart-wrap">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <h2 style="margin:0">Turnaround trend (hourly)</h2>
        <small style="color:var(--mu)">Target: 5.0 - 7.0 min</small>
      </div>
      <div style="position:relative">
        <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">
          <!-- Guide lines -->
          <line x1="${pad}" y1="${h - 16}" x2="${w - pad}" y2="${h - 16}" stroke="var(--ln)" stroke-width="1"/>
          <line x1="${pad}" y1="12" x2="${w - pad}" y2="12" stroke="var(--ln)" stroke-width="1" stroke-dasharray="3,3"/>
          <!-- Trend line -->
          <polyline points="${polyPts}" fill="none" stroke="var(--d2)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Data points -->
          ${pts.map(function(p) {
            return `<circle cx="${p.x}" cy="${p.y}" r="3" fill="var(--d2)" class="chart-pt" data-val="${p.val} min"/>`;
          }).join("")}
          <!-- Last marker -->
          <circle cx="${lastPt.x}" cy="${lastPt.y}" r="5" fill="var(--ok)" stroke="#fff" stroke-width="1.5"/>
          <text x="${lastPt.x}" y="${Math.max(10, lastPt.y - 8)}" font-size="9" font-weight="700" fill="var(--d1)" text-anchor="middle">${lastPt.val}m</text>
          <!-- Axis labels -->
          <text x="${pad}" y="${h - 2}" font-size="8.5" fill="var(--mu)">Earliest</text>
          <text x="${w - pad}" y="${h - 2}" font-size="8.5" fill="var(--mu)" text-anchor="end">Latest</text>
        </svg>
        <div id="chart-tooltip" class="chart-tip"></div>
      </div>
    </div>

    <!-- Compact container pipeline counts -->
    <div class="card">
      <h2 style="margin-bottom:8px">Container pipeline</h2>
      ${STG.map(function(s, i) {
        var cnt = (k.pipelineCounts && k.pipelineCounts[i]) || 0;
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--ln)">
          <span><b>Stage ${i}</b>: ${s}</span>
          <span class="p">${cnt} containers</span>
        </div>`;
      }).join("")}
    </div>
  </div>`;
};

// ===== 2. Ships and Docks =====
V.ships = function() {
  var k = D.kpis || {};
  var berthWins = k.berthWindows || {};
  var arrivals = waiting();
  var departures = (D.ships || []).filter(function(s) {
    return s.status === "Departed" || s.st === "Departed";
  }).slice(-5).reverse();

  return `<p style="color:var(--mu);margin:0 0 12px;font-size:13px">Quay berth lanes with 5-7 min dwell target, arrivals triage, and departure audit.</p>
  
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
    <h2 style="margin:0">Active Berth Lanes</h2>
    <button class="btn sm" data-a="openShipDrawer">+ Register Arriving Ship</button>
  </div>

  <!-- Berths as lanes with dwell timers & window states -->
  <div class="g g2">
    ${(D.berths || []).map(function(b) {
      var st = b.st || b.status;
      var shipText = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "No vessel docked");
      var win = berthWins[b.id] || { dwell_seconds: b.dwell_seconds || 0, window_state: b.window_state };
      var laneCls = win.window_state ? win.window_state : (st === "Occupied" ? "on_track" : (st === "Maintenance" ? "overrun" : ""));
      var stateLabel = win.window_state ? win.window_state.replace('_', ' ') : st;

      return `<div class="lane ${laneCls}">
        <div class="lane-head">
          <div>
            <b>Berth ${esc(b.id)}</b>: <span style="font-weight:600">${esc(shipText)}</span>
            ${st === "Occupied" ? `<div style="font-size:11px;color:var(--mu);margin-top:2px">Dwell: <b class="dwell-node" data-berth="${esc(b.id)}">${formatDwell(win.dwell_seconds)}</b> (target 5-7m)</div>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            ${pill(stateLabel, cls(stateLabel))}
            ${st === "Occupied" ? `<button class="btn sm" data-a="dep" data-i="${esc(shipText)}">Depart</button>` : `<button class="btn alt sm" data-a="tb" data-i="${esc(b.id)}">${st === "Vacant" ? "Set maintenance" : "Reopen"}</button>`}
          </div>
        </div>
      </div>`;
    }).join("")}
  </div>

  <div class="g gm" style="margin-top:10px">
    <!-- Arrivals queue -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <h2 style="margin:0">Arrivals Queue (${arrivals.length})</h2>
        <small style="color:var(--mu)">Waiting for berth allocation</small>
      </div>
      ${arrivals.length ? tbl(["Vessel", "Priority", "Cargo", "Boxes", "Status", "Action"], arrivals.map(function(s) {
        var name = s.n || s.name;
        var pr = s.pr || s.priority;
        var st = s.st || s.status;
        var cargo = s.type || s.cargo_type;
        var cnt = nbox(name);
        var primaryAction = st === "Approaching" ?
          `<button class="btn alt sm" data-a="arr" data-i="${esc(name)}">Arrived</button>` :
          `<button class="btn sm" data-a="pick" data-i="${esc(name)}">Allocate</button>`;
        var removeBtn = `<button class="btn alt sm" data-a="rm" data-i="${esc(name)}" title="Remove">✕</button>`;
        return [
          `<b>${esc(name)}</b>`,
          pill(pr, prc(pr)),
          esc(cargo),
          cnt,
          pill(st, cls(st)),
          `<div style="display:flex;gap:4px">${primaryAction}${removeBtn}</div>`
        ];
      })) : '<p class="empty">No arriving vessels in queue.</p>'}
    </div>

    <!-- Recent Departures -->
    <div class="card">
      <h2 style="margin-bottom:8px">Recent Departures (${departures.length})</h2>
      ${departures.length ? tbl(["Vessel", "Cargo", "Departed"], departures.map(function(s) {
        var name = s.n || s.name;
        var cargo = s.type || s.cargo_type;
        var departedTime = s.departed_at ? new Date(s.departed_at).toTimeString().slice(0, 5) : "Today";
        return [esc(name), esc(cargo), departedTime];
      })) : '<p class="empty">No departed vessels logged yet.</p>'}
    </div>
  </div>`;
};

// ===== 3. Smart Allocation =====
V.allocation = function() {
  var q = waiting();
  if (SEL && !q.some(function(s) { return (s.n || s.name) === SEL; })) SEL = null;
  if (!SEL && q[0]) {
    SEL = q[0].n || q[0].name;
    if (!REC) {
      API.get("/api/allocation/recommend?ship=" + encodeURIComponent(SEL)).then(function(r) {
        REC = r;
        safeRender();
      }).catch(function() {});
    }
  }

  var left = `<div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h2 style="margin:0">Waiting queue (${q.length})</h2>
    </div>
    ${q.length ? q.map(function(s) {
      var name = s.n || s.name;
      var pr = s.pr || s.priority;
      var st = s.st || s.status;
      var type = s.type || s.cargo_type;
      var eta = s.eta !== undefined ? s.eta : s.eta_min;
      return `<button class="qi ${name === SEL ? "on" : ""}" data-a="pick" data-i="${esc(name)}">
        <b>${esc(name)}</b> ${pill(pr, prc(pr))}
        <small>${nbox(name)} containers · ${esc(type)}</small>
        <small>${st === "Approaching" ? "ETA " + eta + " min" : "At anchorage, ready"}</small>
      </button>`;
    }).join("") : '<p class="empty">Nothing is waiting for allocation.</p>'}
  </div>`;

  if (!SEL) {
    return `<div class="al">${left}<div class="card"><p class="empty">Select an arriving vessel from the queue to view its recommended plan.</p></div></div>`;
  }

  var s = ship(SEL);
  var cs = (D.conts || []).filter(function(c) { return (c.ship || c.ship_id) === (s.n || s.name); });

  // Group containers by cargo & priority for summary
  var cargoSummary = {};
  var prioSummary = {};
  cs.forEach(function(c) {
    var cargo = c.c || c.cargo_type || "General";
    var pr = c.pr || c.priority || "Medium";
    cargoSummary[cargo] = (cargoSummary[cargo] || 0) + 1;
    prioSummary[pr] = (prioSummary[pr] || 0) + 1;
  });
  var summaryText = Object.keys(cargoSummary).map(function(k) { return cargoSummary[k] + " " + k; }).join(", ") +
    " (" + Object.keys(prioSummary).map(function(k) { return prioSummary[k] + " " + k + " priority"; }).join(", ") + ")";

  var rec = REC || {
    berths: (D.berths || []).filter(function(b) { return (b.st || b.status) === "Vacant"; }).map(function(b) { return { id: b.id, label: "Berth " + b.id }; }),
    cranes: (D.cranes || []).filter(function(c) { return (c.st || c.status) !== "Maintenance"; }).map(function(c) { return { id: c.id, score: 90 }; }),
    vehicles: (D.trucks || []).filter(function(v) { return (v.st || v.status) !== "Maintenance"; }).map(function(v) { return { id: v.id, score: 85 }; }),
    drivers: (D.drivers || []).filter(function(d) { return d.duty === "Available"; }).map(function(d) { return { name: d.n || d.name, score: 88 }; }),
    warehouses: (D.wh || []).filter(function(w) { return (w.t || w.type) !== "Rail load"; }).map(function(w) { return { name: w.n || w.name, free_pct: 100 - (w.u || w.utilization_pct) }; }),
    dispatches: DEST,
    defaults: {
      berth_id: (D.berths || []).find(function(b) { return (b.st || b.status) === "Vacant"; })?.id,
      crane_id: (D.cranes || []).find(function(c) { return (c.st || c.status) !== "Maintenance"; })?.id,
      vehicle_id: (D.trucks || []).find(function(v) { return (v.st || v.status) !== "Maintenance"; })?.id,
      driver_name: (D.drivers || []).find(function(d) { return d.duty === "Available"; })?.name,
      warehouse_name: (D.wh || [])[0]?.name,
      dispatch_route: cs.length >= 6 ? DEST[0] : DEST[2],
      estimated_time: "14:48"
    },
    warnings: []
  };

  var bad = rec.warnings || [];
  if (!rec.berths.length && !bad.some(function(w) { return w.includes("berth"); })) bad.push("No berth is free. Reopen a berth or depart a docked vessel first.");
  if (!rec.cranes.length && !bad.some(function(w) { return w.includes("crane"); })) bad.push("No crane is available.");
  if (!rec.vehicles.length && !bad.some(function(w) { return w.includes("vehicle"); })) bad.push("No vehicle is available.");
  if (!rec.drivers.length && !bad.some(function(w) { return w.includes("driver"); })) bad.push("No driver is available. Set a driver to Available on Fleet.");

  // Helper for popovers showing top 3 candidates
  var whyPop = function(items, labelKey) {
    var top3 = (items || []).slice(0, 3).map(function(x) {
      return (x[labelKey] || x.id || x.name) + " (" + (x.score !== undefined ? x.score : "") + ")";
    }).join("<br>");
    return `<div class="pop-wrap"><button type="button" class="pop-btn" data-a="togglePop">Why?</button><div class="pop-box"><b>Top candidates:</b><br>${top3 || "No candidates"}</div></div>`;
  };

  var st = function(n, l, k, h, popHtml) {
    return `<div class="stp">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <small>${n} ${l}</small>
        ${popHtml || ""}
      </div>
      <select id="o_${k}">${h}</select>
    </div>`;
  };

  var isExpanded = Boolean(EXPANDED_GROUPS['alloc-conts']);

  return `<div class="al">${left}<div>
    <div class="card dk1">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center">
        <div>
          <h2 style="margin:0">${esc(s.n || s.name)}</h2>
          <small style="opacity:.85">${cs.length} containers · ${esc(s.type || s.cargo_type)} cargo</small>
        </div>
        <div>${pill((s.pr || s.priority) + " priority", prc(s.pr || s.priority))} ${pill(s.st || s.status, cls(s.st || s.status))}</div>
      </div>

      <div class="flow">
        ${st(1, "Dock", "berth", opt(rec.berths.map(function(b) { return [b.id, b.label || ("Berth " + b.id)]; }), rec.defaults.berth_id))}
        ${st(2, "Crane", "crane", opt(rec.cranes.map(function(x) { return [x.id, x.id + (x.score !== undefined ? " (" + x.score + ")" : "")]; }), rec.defaults.crane_id), whyPop(rec.cranes, "id"))}
        ${st(3, "Vehicle", "truck", opt(rec.vehicles.map(function(x) { return [x.id, x.id + (x.score !== undefined ? " (" + x.score + ")" : "")]; }), rec.defaults.vehicle_id), whyPop(rec.vehicles, "id"))}
        ${st(4, "Driver", "driver", opt(rec.drivers.map(function(x) { var name = x.name || x.id; return [name, name + (x.score !== undefined ? " (" + x.score + ")" : "")]; }), rec.defaults.driver_name), whyPop(rec.drivers, "name"))}
        ${st(5, "Warehouse", "wh", opt(rec.warehouses.map(function(x) { var name = x.name || x.n; return [name, name + " (" + (x.free_pct !== undefined ? x.free_pct : (100 - x.u)) + "% free)"]; }), rec.defaults.warehouse_name))}
        ${st(6, "Dispatch", "disp", opt(rec.dispatches.map(function(x) { return [x]; }), rec.defaults.dispatch_route))}
      </div>

      ${bad.map(function(b) { return '<div class="warn">' + esc(b) + "</div>"; }).join("")}

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px">
        <span style="font-size:12px;opacity:.9">Estimated dispatch: <b>${esc(rec.defaults.estimated_time || "14:48")}</b></span>
        <div style="display:flex;gap:6px">
          <button class="btn dkb sm" data-a="quickAlloc" data-i="${esc(s.n || s.name)}">⚡ Quick Auto-Allocate</button>
          <button class="btn dkb sm" data-a="redo">Reset Recommended</button>
          <button class="btn dkb" data-a="approve" ${bad.length ? "disabled" : ""}>Approve Allocation</button>
        </div>
      </div>
    </div>

    <!-- Summarized Containers on Ship (Cleaned) -->
    <div class="card" style="margin-top:12px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <h2 style="margin:0">Manifest Summary (${cs.length} containers)</h2>
          <small style="color:var(--mu)">${esc(summaryText)}</small>
        </div>
        <button class="btn alt sm" data-a="toggleGroup" data-i="alloc-conts">${isExpanded ? "Hide details" : "Expand all rows"}</button>
      </div>

      ${isExpanded ? `<div style="margin-top:10px">${tbl(["Container ID", "Bill of Lading", "Booking No", "Cargo", "Priority"], cs.map(function(c) {
        return [esc(c.id), esc(c.bl || c.bill_of_lading), esc(c.bk || c.booking_no), esc(c.c || c.cargo_type), pill(c.pr || c.priority, prc(c.pr || c.priority))];
      }))}</div>` : ""}
    </div>
  </div></div>`;
};

// ===== 4. Fleet, Drivers and Equipment =====
V.fleet = function() {
  var trucks = D.trucks || [];
  var drivers = D.drivers || [];
  var cranes = D.cranes || [];
  var maint = D.maint || [];

  // Summary counts
  var availVehicles = trucks.filter(function(v) { return v.status === "Idle" || v.status === "Moving"; }).length;
  var lowFuelVehicles = trucks.filter(function(v) { return (v.f !== undefined ? v.f : v.fuel_pct) < 35; }).length;
  var inService = trucks.filter(function(v) { return v.status === "Maintenance"; }).length + cranes.filter(function(c) { return c.status === "Maintenance"; }).length;
  var idleCranes = cranes.filter(function(c) { return c.status === "Idle"; }).length;

  // Needs attention triage
  var needsAttention = [];
  trucks.forEach(function(v) {
    var f = v.f !== undefined ? v.f : v.fuel_pct;
    var h = v.h !== undefined ? v.h : v.health_pct;
    if (f < 35) needsAttention.push({ type: 'vehicle', id: v.id, label: v.id + ' low fuel (' + Math.round(f) + '%)', action: 'rf', actLabel: 'Refuel' });
    else if (h < 65 || v.status === "Maintenance") needsAttention.push({ type: 'vehicle', id: v.id, label: v.id + ' ' + (v.status === "Maintenance" ? 'in service' : 'low health (' + Math.round(h) + '%)'), action: 'tt', actLabel: v.status === "Maintenance" ? 'Return' : 'Service' });
  });
  cranes.forEach(function(c) {
    if (c.status === "Maintenance" || c.health < 70) {
      needsAttention.push({ type: 'crane', id: c.id, label: c.id + ' ' + (c.status === "Maintenance" ? 'in maintenance' : 'low health (' + c.health + '%)'), action: 'tc', actLabel: c.status === "Maintenance" ? 'Return' : 'Service' });
    }
  });

  return `<p style="color:var(--mu);margin:0 0 12px;font-size:13px">Fleet telemetry, driver shifts, quay crane health, and scheduled maintenance.</p>

  <!-- Summary row -->
  <div class="g g5" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">
    <div class="card kpi"><small>Available vehicles</small><b>${availVehicles}</b><span>Of ${trucks.length} total</span></div>
    <div class="card kpi"><small>Low fuel vehicles</small><b>${lowFuelVehicles}</b><span>Below 35% threshold</span></div>
    <div class="card kpi"><small>Assets in service</small><b>${inService}</b><span>Cranes & trucks</span></div>
    <div class="card kpi"><small>Idle quay cranes</small><b>${idleCranes}</b><span>Ready for berthing</span></div>
  </div>

  <!-- Needs attention triage banner -->
  ${needsAttention.length ? `<div class="card" style="margin-bottom:12px;border-left:4px solid var(--wa)">
    <h2 style="margin:0 0 8px">⚠️ Assets Needing Attention (${needsAttention.length})</h2>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      ${needsAttention.map(function(na) {
        return `<span class="p wa" style="display:inline-flex;align-items:center;gap:6px">
          ${esc(na.label)}
          <button class="btn sm" data-a="${esc(na.action)}" data-i="${esc(na.id)}">${esc(na.actLabel)}</button>
        </span>`;
      }).join("")}
    </div>
  </div>` : ""}

  <!-- Tabbed Interface -->
  <div class="tab-bar">
    <button class="tab-btn ${ACTIVE_TAB === 'vehicles' ? 'on' : ''}" data-a="switchTab" data-i="vehicles">Vehicles (${trucks.length})</button>
    <button class="tab-btn ${ACTIVE_TAB === 'drivers' ? 'on' : ''}" data-a="switchTab" data-i="drivers">Drivers (${drivers.length})</button>
    <button class="tab-btn ${ACTIVE_TAB === 'cranes' ? 'on' : ''}" data-a="switchTab" data-i="cranes">Cranes (${cranes.length})</button>
    <button class="tab-btn ${ACTIVE_TAB === 'maint' ? 'on' : ''}" data-a="switchTab" data-i="maint">Maintenance (${maint.length})</button>
  </div>

  <!-- Tab 1: Vehicles -->
  ${ACTIVE_TAB === 'vehicles' ? `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h2 style="margin:0">Vehicle Registry</h2>
      <div class="fr">
        ${field("Fuel %", '<input id="vf" type="number" min="0" max="100" value="100" style="width:70px">')}
        ${field("Health %", '<input id="vh" type="number" min="0" max="100" value="100" style="width:70px">')}
        <button class="btn sm" data-a="addTruck">+ Add Vehicle</button>
      </div>
    </div>
    ${tbl(["ID", "Fuel", "Health", "Status", "Primary Action", "Menu"], trucks.map(function(t) {
      var f = t.f !== undefined ? t.f : t.fuel_pct;
      var h = t.h !== undefined ? t.h : t.health_pct;
      var st = t.st || t.status;
      return [
        `<b>${esc(t.id)}</b>`,
        bar(f, lv(f)) + Math.round(f) + "%",
        bar(h, lv(h)) + Math.round(h) + "%",
        pill(st, cls(st)),
        `<button class="btn sm" data-a="rf" data-i="${esc(t.id)}">Refuel</button>`,
        `<button class="btn alt sm" data-a="tt" data-i="${esc(t.id)}">${st === "Maintenance" ? "Return" : "Service"}</button>`
      ];
    }))}
  </div>` : ""}

  <!-- Tab 2: Drivers -->
  ${ACTIVE_TAB === 'drivers' ? `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h2 style="margin:0">Driver Roster & Trips</h2>
      <div class="fr">
        ${field("Full Name", '<input id="dn" placeholder="e.g. Ramesh Kumar">')}
        <button class="btn sm" data-a="addDrv">+ Add Driver</button>
      </div>
    </div>
    ${tbl(["Driver", "Duty Status", "Hours Today", "Trips Completed", "Action"], drivers.map(function(d) {
      var name = d.n || d.name;
      var hrs = d.hrs !== undefined ? d.hrs : d.hours_today;
      return [
        `<b>${esc(name)}</b>`,
        pill(d.duty, cls(d.duty)),
        hrs + " h",
        d.trips,
        d.duty === "On trip" ? '<span style="color:var(--mu);font-size:11px">On trip</span>' :
          `<button class="btn alt sm" data-a="td" data-i="${esc(name)}">${d.duty === "Available" ? "Set off duty" : "Set available"}</button>`
      ];
    }))}
  </div>` : ""}

  <!-- Tab 3: Cranes -->
  ${ACTIVE_TAB === 'cranes' ? `<div class="card">
    <h2 style="margin-bottom:10px">Quay Crane Status & Health</h2>
    ${tbl(["Crane ID", "Status", "Health", "Utilization", "Action"], cranes.map(function(c) {
      var st = c.st || c.status;
      var h = c.h !== undefined ? c.h : c.health;
      var u = c.u !== undefined ? c.u : c.utilization;
      return [
        `<b>${esc(c.id)}</b>`,
        pill(st, cls(st)),
        bar(h, lv(h)) + h + "%",
        u + "%",
        `<button class="btn alt sm" data-a="tc" data-i="${esc(c.id)}">${st === "Maintenance" ? "Return to service" : "Send to service"}</button>`
      ];
    }))}
  </div>` : ""}

  <!-- Tab 4: Maintenance -->
  ${ACTIVE_TAB === 'maint' ? `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h2 style="margin:0">Scheduled Maintenance</h2>
      <div class="fr">
        ${field("Asset", '<select id="ma">' + opt(trucks.map(function(t) { return [t.id]; }).concat(cranes.map(function(c) { return [c.id]; }))) + "</select>")}
        ${field("Task", '<input id="mt" placeholder="e.g. Cable replacement">')}
        ${field("Scheduled", '<input id="mw" placeholder="Tomorrow 10:00">')}
        <button class="btn sm" data-a="addM">Schedule</button>
      </div>
    </div>
    ${maint.length ? tbl(["Asset ID", "Task", "When", "Action"], maint.map(function(m, i) {
      var assetId = Array.isArray(m) ? m[0] : m.asset_id;
      var task = Array.isArray(m) ? m[1] : m.task;
      var when = Array.isArray(m) ? m[2] : m.scheduled_for;
      var id = Array.isArray(m) ? (m[3] !== undefined ? m[3] : i) : m.id;
      return [
        `<b>${esc(assetId)}</b>`,
        esc(task),
        esc(when),
        `<button class="btn alt sm" data-a="dm" data-i="${esc(id)}">Mark Done</button>`
      ];
    })) : '<p class="empty">No pending maintenance tasks scheduled.</p>'}
  </div>` : ""}`;
};

// ===== 5. Container Logistics =====
V.containers = function() {
  return `<p style="color:var(--mu);margin:0 0 12px;font-size:13px">5-stage container logistics pipeline grouped by vessel with universal search.</p>

  <div class="card" style="margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div style="flex:1;min-width:240px">
        <input id="q" style="width:100%" placeholder="🔍 Search by Container ID, Bill of Lading, Booking No, or Vessel..." oninput="board(this.value)">
      </div>
      <button class="btn sm" data-a="openContainerDrawer">+ Add Container</button>
    </div>
    <div id="res" style="margin-top:6px;font-size:12px"></div>
  </div>

  <div class="board" id="brd"></div>`;
};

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
  if (brd) {
    brd.innerHTML = STG.map(function(s, stageIdx) {
      var stageItems = L.filter(function(c) { return (c.s !== undefined ? c.s : c.stage) === stageIdx; });

      // Group stage items by ship
      var shipGroups = {};
      stageItems.forEach(function(c) {
        var shipName = c.ship || c.ship_id || "Unassigned";
        if (!shipGroups[shipName]) shipGroups[shipName] = [];
        shipGroups[shipName].push(c);
      });

      var groupKeys = Object.keys(shipGroups);

      return `<div class="col" data-stage="${stageIdx}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <h3 style="margin:0">${esc(s)}</h3>
          <span class="p">${stageItems.length}</span>
        </div>

        ${groupKeys.length ? groupKeys.map(function(shipName) {
          var items = shipGroups[shipName];
          var grpKey = 'grp-' + stageIdx + '-' + shipName;
          var isExpanded = Boolean(EXPANDED_GROUPS[grpKey]);
          var prio = items[0]?.pr || items[0]?.priority || "Medium";
          var cargo = items[0]?.c || items[0]?.cargo_type || "General";
          var nextStage = stageIdx < 4 ? stageIdx + 1 : null;

          return `<div class="chip ${prio}" style="margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div>
                <b>${esc(shipName)}</b>
                <small style="display:block;opacity:.8">${items.length} ${esc(cargo)} (${esc(prio)})</small>
              </div>
              <button class="btn alt sm" style="padding:1px 6px;font-size:10px" data-a="toggleGroup" data-i="${esc(grpKey)}">
                ${isExpanded ? "▲" : "▼"}
              </button>
            </div>

            <!-- Group Action Button -->
            ${nextStage !== null ? `<div style="margin-top:6px">
              <button class="btn sm" style="width:100%;font-size:11px;padding:3px" data-a="moveGroup" data-stage="${nextStage}" data-ship="${esc(shipName)}">
                Move all to Stage ${nextStage} (${STG[nextStage]})
              </button>
            </div>` : ""}

            <!-- Expanded Container List -->
            ${isExpanded ? `<div style="margin-top:8px;padding-top:6px;border-top:1px dashed var(--ln);font-size:11px">
              ${items.map(function(c) {
                return `<div style="display:flex;justify-content:space-between;align-items:center;padding:2px 0">
                  <span>${esc(c.id)}</span>
                  ${nextStage !== null ? `<button class="btn alt sm" style="padding:1px 4px;font-size:10px" data-a="adv" data-i="${esc(c.id)}">→</button>` : ""}
                </div>`;
              }).join("")}
            </div>` : ""}
          </div>`;
        }).join("") : '<p style="font-size:11px;color:var(--mu);text-align:center;margin-top:20px">No containers</p>'}
      </div>`;
    }).join("");
  }

  var res = $("#res");
  if (res) {
    res.innerHTML = q ? (L.length ? `Found ${L.length} match(es): ` + L.slice(0, 3).map(function(c) {
      return `<b>${esc(c.id)}</b> on ${esc(c.ship || c.ship_id)} (${esc(STG[c.s !== undefined ? c.s : c.stage])})`;
    }).join(" · ") : '<span style="color:var(--bd)">No matching container found.</span>') : "";
  }
}

// ===== 6. Warehouse and Dispatch =====
V.warehouse = function() {
  var wh = D.wh || [];
  var disp = D.disp || [];
  var conts = D.conts || [];

  return `<p style="color:var(--mu);margin:0 0 12px;font-size:13px">Intermodal yard capacity tracking and rail/road freight schedules.</p>

  <div class="g g2">
    <!-- Capacity Monitoring with Container Breakdown -->
    <div class="card">
      <h2 style="margin-bottom:12px">Storage & Yard Capacity</h2>
      ${wh.map(function(w) {
        var name = w.n || w.name;
        var u = w.u !== undefined ? w.u : w.utilization_pct;
        var cap = w.capacity_units || 50;
        var base = w.base_load_units || 0;
        var assigned = conts.filter(function(c) { return (c.warehouse_id === w.id || c.warehouse === name) && (c.stage === undefined || c.stage < 4); });

        return `<div style="margin-bottom:14px;border-bottom:1px solid var(--ln);padding-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <span><b>${esc(name)}</b> <small style="color:var(--mu)">(${esc(w.type || w.t)})</small></span>
            <b>${u}%</b>
          </div>
          ${bar(u, u >= 85 ? "bd" : (u >= 70 ? "wa" : ""))}
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:11px">
            <span style="color:var(--mu)">Load: ${base + assigned.length} / ${cap} units (${assigned.length} assigned)</span>
            ${u >= 85 ? '<span class="p bd" style="font-size:10px">Near Capacity</span>' : ""}
          </div>
        </div>`;
      }).join("")}
    </div>

    <!-- Dispatch Plans Linked to Containers -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <h2 style="margin:0">Rail & Road Dispatch Schedules</h2>
      </div>
      <div class="fr" style="margin-bottom:12px">
        ${field("Route", '<select id="dr">' + opt(DEST.map(function(x) { return [x]; })) + "</select>")}
        ${field("Departs", '<input id="dt" type="time" value="16:00">')}
        <button class="btn sm" data-a="addD">Plan dispatch</button>
      </div>

      ${tbl(["Plan", "Mode", "Destination", "Departs", "Manifest", "Status", "Action"], disp.map(function(d) {
        var mode = d.m || d.mode;
        var to = d.to || d.destination;
        var t = d.t || d.departs_at;
        var n = d.n !== undefined ? d.n : d.container_count;
        var st = d.st || d.status;
        var linkedConts = conts.filter(function(c) { return c.dispatch_id === d.id; });
        var shipNames = Array.from(new Set(linkedConts.map(function(c) { return c.ship_id || c.ship; }))).join(", ") || "-";

        return [
          `<b>${esc(d.id)}</b>`,
          esc(mode),
          esc(to),
          esc(t),
          `<small>${n} boxes (${esc(shipNames)})</small>`,
          pill(st, cls(st)),
          st === "Departed" ? '<span style="color:var(--mu);font-size:11px">Departed</span>' :
            `<button class="btn sm" data-a="dd" data-i="${esc(d.id)}">Depart</button>`
        ];
      }))}
    </div>
  </div>`;
};

// ===== 7. Analytics and Sustainability =====
V.analytics = function() {
  var k = D.kpis || {
    fuelUsedTodayL: 2140,
    co2Tonnes: 9.9,
    tripsCompleted: 51,
    comparisonTable: [],
    insights: []
  };

  var insights = k.insights || [];
  var compRows = k.comparisonTable || [];

  return `<p style="color:var(--mu);margin:0 0 12px;font-size:13px">Operational benchmarks, fuel emissions tracking, and real-time terminal insights.</p>

  <div class="g g3">
    <div class="card kpi"><small>Fuel used today</small><b>${(k.fuelUsedTodayL || 0).toLocaleString()} L</b><span>Measured telemetry</span></div>
    <div class="card kpi"><small>CO2 emitted today</small><b>${k.co2Tonnes} t</b><span>Diesel factor 2.68 kg/L</span></div>
    <div class="card kpi"><small>Trips completed</small><b>${k.tripsCompleted}</b><span>Active driver log</span></div>
  </div>

  <div class="g gm" style="margin-top:12px">
    <!-- Server-Generated Real-Time Insights -->
    <div class="card">
      <h2 style="margin-bottom:8px">Real-Time Operational Insights</h2>
      ${insights.length ? insights.map(function(ins) {
        return `<div class="alert ${esc(ins.level)}" style="padding:6px 0">
          <span>${esc(ins.message)}</span>
        </div>`;
      }).join("") : '<p class="empty">All operational parameters within expected variance.</p>'}
    </div>

    <!-- Manual vs PortSync Benchmark Table -->
    <div class="card">
      <h2 style="margin-bottom:8px">Manual Process vs PortSync</h2>
      ${tbl(["Metric", "Manual", "PortSync", "Change"], compRows.map(function(r) {
        return [esc(r.metric), esc(r.manual), `<b>${esc(r.portSync)}</b>`, pill(r.change, "ok")];
      }))}
    </div>
  </div>`;
};
