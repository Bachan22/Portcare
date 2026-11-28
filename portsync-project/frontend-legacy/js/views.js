/* ===== Views ===== */
var V = {},
  T = {
    dashboard: "Operations dashboard",
    ships: "Ships and docks",
    allocation: "Smart allocation",
    fleet: "Fleet, drivers and equipment",
    containers: "Container logistics",
    warehouse: "Warehouse and dispatch",
    twin: "Digital twin",
    analytics: "Analytics and sustainability",
    assistant: "Operator assistant"
  };

function waiting() {
  return (D.ships || []).filter(function(s) {
    return s.st === "Approaching" || s.st === "Waiting approval" || s.status === "Approaching" || s.status === "Waiting approval";
  });
}

V.dashboard = function() {
  var k = D.kpis || {
    portHealthScore: ST.health,
    dockOccupancy: { percent: 0, occupied: 0, total: (D.berths || []).length },
    avgTurnaround: ST.turn,
    fleetAvailability: { percent: 0, available: 0, total: (D.trucks || []).length },
    idleCranes: { count: 0, total: (D.cranes || []).length },
    pipelineCounts: [0, 0, 0, 0, 0],
    trend: ST.trend
  };

  var w = waiting();
  var trend = k.trend && k.trend.length ? k.trend : ST.trend;

  return `<div class="g g5">
    <div class="card kpi"><small>Port health score</small><b id="hl">${k.portHealthScore}</b><span>Good</span></div>
    <div class="card kpi"><small>Dock occupancy</small><b>${k.dockOccupancy.percent}%</b><span>${k.dockOccupancy.occupied} of ${k.dockOccupancy.total} berths</span></div>
    <div class="card kpi"><small>Avg turnaround</small><b>${k.avgTurnaround.toFixed(1)} min</b><span>Target 5 to 7 min</span></div>
    <div class="card kpi"><small>Fleet availability</small><b>${k.fleetAvailability.percent}%</b><span>${k.fleetAvailability.total} vehicles</span></div>
    <div class="card kpi"><small>Idle cranes</small><b>${k.idleCranes.count}</b><span>Of ${k.idleCranes.total} total</span></div>
  </div>
  <div class="g gm">
    <div class="card dk">
      <h2>Needs your action</h2>
      ${w.length ? w.map(function(s) {
        var name = s.n || s.name;
        var pr = s.pr || s.priority;
        var eta = s.eta !== undefined ? s.eta : s.eta_min;
        var st = s.st || s.status;
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;gap:8px">
          <span><b>${name}</b> ${pill(pr)} <small>${nbox(name)} containers, ${st === "Approaching" ? "ETA " + eta + " min" : "at anchorage"}</small></span>
          <button class="btn dkb sm" data-a="pick" data-i="${name}">Allocate</button>
        </div>`;
      }).join("") : '<p style="margin:0">No ships are waiting. Add one on Ships and docks.</p>'}
    </div>
    <div class="card">
      <h2>Berth status</h2>
      ${(D.berths || []).map(function(b) {
        var shipText = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "");
        return `<div style="display:flex;justify-content:space-between;padding:5px 0"><span>${b.id} ${shipText}</span>${pill(b.st || b.status, cls(b.st || b.status))}</div>`;
      }).join("")}
    </div>
  </div>
  <div class="g gm">
    <div class="card">
      <h2>Ship queue</h2>
      ${tbl(["Ship", "Priority", "Containers", "Status"], (D.ships || []).filter(function(s) {
        return (s.st || s.status) !== "Departed";
      }).map(function(s) {
        var name = s.n || s.name;
        var pr = s.pr || s.priority;
        var st = s.st || s.status;
        return [name, pill(pr, prc(pr)), nbox(name), pill(st, cls(st))];
      }))}
    </div>
    <div class="card">
      <h2>Live alerts</h2>
      ${(D.alerts || []).length ? (D.alerts || []).map(function(a) {
        return `<div class="alert ${a.t || a.level}"><span>${a.m || a.message}</span><button data-a="dis" data-i="${a.id !== undefined ? a.id : 0}" aria-label="Dismiss">x</button></div>`;
      }).join("") : '<p class="empty">No alerts.</p>'}
    </div>
  </div>
  <div class="g g2">
    <div class="card">
      <h2>Turnaround trend</h2>
      <svg viewBox="0 0 300 100" style="width:100%;height:auto">
        <polyline points="${trend.map(function(v, i) {
          return (i * 27).toFixed(0) + "," + (90 - (v - 5.5) / 2.5 * 80).toFixed(0);
        }).join(" ")}" fill="none" stroke="var(--d2)" stroke-width="3"/>
        <text x="2" y="98" font-size="9" fill="var(--mu)">Turnaround per hour (min)</text>
      </svg>
    </div>
    <div class="card">
      <h2>Container pipeline</h2>
      ${STG.map(function(s, i) {
        return `<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${s}</span><b>${k.pipelineCounts[i] || 0}</b></div>`;
      }).join("")}
    </div>
  </div>`;
};

V.ships = function() {
  return `<div class="g g5" style="grid-template-columns:repeat(4,1fr)">
    ${(D.berths || []).map(function(b) {
      var st = b.st || b.status;
      var shipText = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "Nobody here");
      return `<div class="card berth ${st}">
        <b>Berth ${b.id}</b><br>${pill(st, cls(st))}
        <p style="margin:8px 0">${shipText}</p>
        ${st === "Occupied" ? "" : `<button class="btn alt sm" data-a="tb" data-i="${b.id}">${st === "Vacant" ? "Set to maintenance" : "Reopen berth"}</button>`}
      </div>`;
    }).join("")}
  </div>
  <div class="card" style="margin-bottom:12px">
    <h2>Register an arriving ship</h2>
    <div class="fr">
      ${field("Ship name", '<input id="sn" placeholder="MV Ganga">')}
      ${field("Priority", '<select id="sp">' + opt([["High"], ["Medium"], ["Low"]], "Medium") + "</select>")}
      ${field("Cargo type", '<select id="sy">' + opt([["General"], ["Reefer"], ["Hazmat"]]) + "</select>")}
      ${field("Containers", '<input id="sc" type="number" min="1" max="40" value="6" style="width:90px">')}
      ${field("ETA (min)", '<input id="se" type="number" min="0" value="15" style="width:90px">')}
      <button class="btn" data-a="addShip">Add ship</button>
    </div>
  </div>
  <div class="card">
    <h2>All ships</h2>
    ${tbl(["Ship", "Priority", "Cargo", "Containers", "Status", "Berth", "Actions"], (D.ships || []).map(function(s) {
      var name = s.n || s.name;
      var pr = s.pr || s.priority;
      var st = s.st || s.status;
      var cargo = s.type || s.cargo_type;
      var berthText = s.b || s.berth_id || "-";
      var a = st === "Approaching" ? `<button class="btn alt sm" data-a="arr" data-i="${name}">Mark arrived</button>` : "";
      a += (st === "Approaching" || st === "Waiting approval") ? `<button class="btn sm" data-a="pick" data-i="${name}">Allocate</button><button class="btn alt sm" data-a="rm" data-i="${name}">Remove</button>` : "";
      a += st === "Docked" ? `<button class="btn sm" data-a="dep" data-i="${name}">Depart</button>` : "";
      return [name, pill(pr, prc(pr)), cargo, nbox(name), pill(st, cls(st)), berthText, a || "-"];
    }))}
  </div>`;
};

V.allocation = function() {
  var q = waiting();
  if (SEL && !q.some(function(s) { return (s.n || s.name) === SEL; })) SEL = null;
  if (!SEL && q[0]) {
    SEL = q[0].n || q[0].name;
    // trigger recommendation fetch asynchronously
    if (!REC) {
      API.get("/api/allocation/recommend?ship=" + encodeURIComponent(SEL)).then(function(r) {
        REC = r;
        render();
      }).catch(function() {});
    }
  }

  var left = `<div>
    <h2>Waiting for allocation (${q.length})</h2>
    ${q.length ? q.map(function(s) {
      var name = s.n || s.name;
      var pr = s.pr || s.priority;
      var st = s.st || s.status;
      var type = s.type || s.cargo_type;
      var eta = s.eta !== undefined ? s.eta : s.eta_min;
      return `<button class="qi ${name === SEL ? "on" : ""}" data-a="pick" data-i="${name}">
        <b>${name}</b> ${pill(pr)}
        <small>${nbox(name)} containers, ${type}</small>
        <small>${st === "Approaching" ? "Arrives in " + eta + " min" : "At anchorage, ready"}</small>
      </button>`;
    }).join("") : '<p class="empty">Nothing is waiting. Add a ship on Ships and docks.</p>'}
  </div>`;

  if (!SEL) {
    return `<div class="al">${left}<div class="card"><p class="empty">Select a ship from the queue to see its allocation plan.</p></div></div>`;
  }

  var s = ship(SEL);
  var cs = (D.conts || []).filter(function(c) { return (c.ship || c.ship_id) === (s.n || s.name); });

  // Use server recommendations if loaded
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
  if (!rec.berths.length && !bad.some(function(w) { return w.includes("berth"); })) bad.push("No berth is free. Reopen a berth or depart a docked ship first.");
  if (!rec.cranes.length && !bad.some(function(w) { return w.includes("crane"); })) bad.push("No crane is available.");
  if (!rec.vehicles.length && !bad.some(function(w) { return w.includes("vehicle"); })) bad.push("No vehicle is available.");
  if (!rec.drivers.length && !bad.some(function(w) { return w.includes("driver"); })) bad.push("No driver is available. Set a driver to Available on Fleet.");

  var st = function(n, l, k, h) { return `<div class="stp"><small>${n} ${l}</small><select id="o_${k}">${h}</select></div>`; };

  return `<div class="al">${left}<div>
    <div class="card dk1">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div><h2 style="margin:0">${s.n || s.name}</h2><small>${cs.length} containers, ${s.type || s.cargo_type} cargo</small></div>
        <div>${pill((s.pr || s.priority) + " priority")} ${pill(s.st || s.status)}</div>
      </div>
      <div class="flow">
        ${st(1, "Dock", "berth", opt(rec.berths.map(function(b) { return [b.id, b.label || ("Berth " + b.id)]; }), rec.defaults.berth_id))}
        ${st(2, "Crane", "crane", opt(rec.cranes.map(function(x) { return [x.id, x.id + (x.score !== undefined ? " (score " + x.score + ")" : "")]; }), rec.defaults.crane_id))}
        ${st(3, "Vehicle", "truck", opt(rec.vehicles.map(function(x) { return [x.id, x.id + (x.score !== undefined ? " (score " + x.score + ")" : "")]; }), rec.defaults.vehicle_id))}
        ${st(4, "Driver", "driver", opt(rec.drivers.map(function(x) { var name = x.name || x.id; return [name, name + (x.score !== undefined ? " (score " + x.score + ")" : "")]; }), rec.defaults.driver_name))}
        ${st(5, "Warehouse", "wh", opt(rec.warehouses.map(function(x) { var name = x.name || x.n; return [name, name + " (" + (x.free_pct !== undefined ? x.free_pct : (100 - x.u)) + "% free)"]; }), rec.defaults.warehouse_name))}
        ${st(6, "Dispatch", "disp", opt(rec.dispatches.map(function(x) { return [x]; }), rec.defaults.dispatch_route))}
      </div>
      ${bad.map(function(b) { return '<div class="warn">' + b + "</div>"; }).join("")}
      <p style="margin:0 0 10px">Estimated dispatch time: <b>${rec.defaults.estimated_time || "14:48"}</b>. On approval, ${cs.length} containers move from Waiting queue to Allocated.</p>
      <button class="btn dkb" data-a="approve" ${bad.length ? "disabled" : ""}>Approve allocation</button>
      <button class="btn dkb" style="opacity:.8" data-a="redo">Reset to recommended</button>
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Containers on ${s.n || s.name}</h2>
      ${tbl(["Container", "Bill of lading", "Cargo", "Priority", "Now", "After approval"], cs.map(function(c) {
        var stage = c.s !== undefined ? c.s : c.stage;
        var pr = c.pr || c.priority;
        return [c.id, c.bl || c.bill_of_lading, c.c || c.cargo_type, pill(pr, prc(pr)), pill(STG[stage]), stage === 0 ? "Allocated" : STG[stage]];
      }))}
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Why these picks</h2>
      <p style="margin:0 0 8px;color:var(--mu)">Scores weigh availability, fuel, equipment health, distance and driver hours. The first option in each list is the highest score.</p>
      ${tbl(["Crane", "Vehicle", "Driver"], [0, 1, 2].map(function(i) {
        var cr = rec.cranes[i];
        var tk = rec.vehicles[i];
        var dr = rec.drivers[i];
        return [
          cr ? cr.id + " " + (cr.score !== undefined ? cr.score : "") : "-",
          tk ? tk.id + " " + (tk.score !== undefined ? tk.score : "") : "-",
          dr ? (dr.name || dr.id) + " " + (dr.score !== undefined ? dr.score : "") : "-"
        ];
      }))}
    </div>
  </div></div>`;
};

V.fleet = function() {
  var asset = (D.trucks || []).map(function(t) { return [t.id]; }).concat((D.cranes || []).map(function(c) { return [c.id]; }));
  return `<div class="g g2">
    <div class="card">
      <h2>Vehicle registry</h2>
      <div class="fr" style="margin-bottom:10px">
        ${field("Fuel %", '<input id="vf" type="number" min="0" max="100" value="100" style="width:80px">')}
        ${field("Health %", '<input id="vh" type="number" min="0" max="100" value="100" style="width:80px">')}
        <button class="btn sm" data-a="addTruck">Add vehicle</button>
      </div>
      ${tbl(["ID", "Fuel", "Health", "Status", "Actions"], (D.trucks || []).map(function(t) {
        var f = t.f !== undefined ? t.f : t.fuel_pct;
        var h = t.h !== undefined ? t.h : t.health_pct;
        var st = t.st || t.status;
        return [
          t.id,
          bar(f, lv(f)) + f + "%",
          bar(h, lv(h)) + h + "%",
          pill(st, cls(st)),
          `<button class="btn alt sm" data-a="rf" data-i="${t.id}">Refuel</button><button class="btn alt sm" data-a="tt" data-i="${t.id}">${st === "Maintenance" ? "Return to service" : "Send to service"}</button>`
        ];
      }))}
    </div>
    <div class="card">
      <h2>Drivers and trips</h2>
      <div class="fr" style="margin-bottom:10px">
        ${field("New driver", '<input id="dn" placeholder="Full name">')}
        <button class="btn sm" data-a="addDrv">Add driver</button>
      </div>
      ${tbl(["Driver", "Duty", "Hours", "Trips", "Actions"], (D.drivers || []).map(function(d) {
        var name = d.n || d.name;
        var hrs = d.hrs !== undefined ? d.hrs : d.hours_today;
        return [
          name,
          pill(d.duty, cls(d.duty)),
          hrs + " h",
          d.trips,
          d.duty === "On trip" ? "-" : `<button class="btn alt sm" data-a="td" data-i="${name}">${d.duty === "Available" ? "Set off duty" : "Set available"}</button>`
        ];
      }))}
    </div>
  </div>
  <div class="g g2">
    <div class="card">
      <h2>Cranes</h2>
      ${tbl(["Crane", "Status", "Health", "Utilization", "Actions"], (D.cranes || []).map(function(c) {
        var st = c.st || c.status;
        var h = c.h !== undefined ? c.h : c.health;
        var u = c.u !== undefined ? c.u : c.utilization;
        return [
          c.id,
          pill(st, cls(st)),
          bar(h, lv(h)) + h + "%",
          u + "%",
          `<button class="btn alt sm" data-a="tc" data-i="${c.id}">${st === "Maintenance" ? "Return to service" : "Send to service"}</button>`
        ];
      }))}
    </div>
    <div class="card">
      <h2>Maintenance schedule</h2>
      <div class="fr" style="margin-bottom:10px">
        ${field("Asset", '<select id="ma">' + opt(asset) + "</select>")}
        ${field("Task", '<input id="mt" placeholder="Brake service">')}
        ${field("When", '<input id="mw" placeholder="Tomorrow 09:00">')}
        <button class="btn sm" data-a="addM">Schedule</button>
      </div>
      ${tbl(["Asset", "Task", "When", ""], (D.maint || []).map(function(m, i) {
        var assetId = Array.isArray(m) ? m[0] : m.asset_id;
        var task = Array.isArray(m) ? m[1] : m.task;
        var when = Array.isArray(m) ? m[2] : m.scheduled_for;
        var id = Array.isArray(m) ? (m[3] !== undefined ? m[3] : i) : m.id;
        return [assetId, task, when, `<button class="btn alt sm" data-a="dm" data-i="${id}">Mark done</button>`];
      }))}
    </div>
  </div>`;
};

V.containers = function() {
  var ns = (D.ships || []).filter(function(s) { return (s.st || s.status) !== "Departed"; }).map(function(s) { return [s.n || s.name]; });
  return `<div class="g g2">
    <div class="card">
      <h2>Track a container</h2>
      <input id="q" style="width:100%" placeholder="Container ID, bill of lading, booking no. or ship">
      <div id="res" style="margin-top:10px"></div>
    </div>
    <div class="card">
      <h2>Add a container</h2>
      <div class="fr">
        ${field("Ship", '<select id="cs">' + opt(ns) + "</select>")}
        ${field("Cargo", '<select id="cc">' + opt([["General"], ["Reefer"], ["Hazmat"]]) + "</select>")}
        ${field("Priority", '<select id="cp">' + opt([["High"], ["Medium"], ["Low"]], "Medium") + "</select>")}
        <button class="btn" data-a="addC">Add</button>
      </div>
    </div>
  </div>
  <div class="board" id="brd"></div>`;
};

function board(q) {
  q = (q || "").toLowerCase();
  var L = (D.conts || []).filter(function(c) {
    var id = c.id || "";
    var bl = c.bl || c.bill_of_lading || "";
    var bk = c.bk || c.booking_no || "";
    var sh = c.ship || c.ship_id || "";
    return !q || (id + bl + bk + sh).toLowerCase().indexOf(q) > -1;
  });

  var brd = $("#brd");
  if (brd) {
    brd.innerHTML = STG.map(function(s, i) {
      var colItems = L.filter(function(c) { return (c.s !== undefined ? c.s : c.stage) === i; });
      return `<div class="col">
        <h3>${s} (${colItems.length})</h3>
        ${colItems.map(function(c) {
          var stage = c.s !== undefined ? c.s : c.stage;
          var pr = c.pr || c.priority;
          var ship = c.ship || c.ship_id;
          var cargo = c.c || c.cargo_type;
          var loc = c.loc || c.location;
          return `<div class="chip ${pr}">
            <b>${c.id}</b><br>${ship} | ${cargo}<br>${loc}
            ${stage < 4 ? `<br><button class="btn alt sm" style="margin-top:4px" data-a="adv" data-i="${c.id}">Move to ${STG[stage + 1]}</button>` : ""}
          </div>`;
        }).join("")}
      </div>`;
    }).join("");
  }

  var res = $("#res");
  if (res) {
    res.innerHTML = q ? (L.length ? L.map(function(c) {
      var stage = c.s !== undefined ? c.s : c.stage;
      return c.id + " | " + (c.bl || c.bill_of_lading) + " | " + (c.bk || c.booking_no) + " | " + (c.ship || c.ship_id) + " | " + STG[stage] + " | " + (c.loc || c.location);
    }).join("<br>") : "No match found.") : "";
  }
}

V.warehouse = function() {
  return `<div class="g g2">
    <div class="card">
      <h2>Capacity monitoring</h2>
      ${(D.wh || []).map(function(w) {
        var name = w.n || w.name;
        var u = w.u !== undefined ? w.u : w.utilization_pct;
        return `<div style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between"><span>${name}</span><b>${u}%</b></div>
          ${bar(u, u > 85 ? "bd" : u > 70 ? "wa" : "")}
          ${u > 85 ? '<small style="color:var(--bd)">Early warning: near capacity</small>' : ""}
        </div>`;
      }).join("")}
    </div>
    <div class="card">
      <h2>Rail and road dispatch plan</h2>
      <div class="fr" style="margin-bottom:10px">
        ${field("Route", '<select id="dr">' + opt(DEST.map(function(x) { return [x]; })) + "</select>")}
        ${field("Departs", '<input id="dt" type="time" value="16:00">')}
        ${field("Containers", '<input id="dn2" type="number" min="1" value="10" style="width:80px">')}
        <button class="btn sm" data-a="addD">Plan dispatch</button>
      </div>
      ${tbl(["Plan", "Mode", "To", "Departs", "Boxes", "Status", "Action"], (D.disp || []).map(function(d) {
        var mode = d.m || d.mode;
        var to = d.to || d.destination;
        var t = d.t || d.departs_at;
        var n = d.n !== undefined ? d.n : d.container_count;
        var st = d.st || d.status;
        return [
          d.id,
          mode,
          to,
          t,
          n,
          pill(st, cls(st)),
          st === "Departed" ? "-" : `<button class="btn sm" data-a="dd" data-i="${d.id}">Mark departed</button>`
        ];
      }))}
    </div>
  </div>`;
};

V.analytics = function() {
  var k = D.kpis || {
    fuelUsedTodayL: 2140,
    co2Tonnes: 9.9,
    tripsCompleted: 51,
    comparisonTable: [
      { metric: "Ship turnaround", manual: "11.5 min", portSync: "6.2 min", change: "46% faster" },
      { metric: "Crane idle time", manual: "34%", portSync: "9%", change: "74% lower" },
      { metric: "Container yard wait", manual: "9.2 h", portSync: "5.6 h", change: "39% lower" },
      { metric: "Fuel cost per day", manual: "Rs 1.84 L", portSync: "Rs 1.41 L", change: "23% lower" },
      { metric: "CO2 per day", manual: "12.6 t", portSync: "9.9 t", change: "21% lower" }
    ]
  };

  return `<div class="g g3">
    <div class="card kpi"><small>Fuel used today</small><b>${(k.fuelUsedTodayL || 0).toLocaleString()} L</b><span>6% below plan</span></div>
    <div class="card kpi"><small>CO2 emitted today</small><b>${k.co2Tonnes} t</b><span>2.7 t saved vs manual</span></div>
    <div class="card kpi"><small>Trips completed</small><b>${k.tripsCompleted}</b><span>From driver records</span></div>
  </div>
  <div class="g g2">
    <div class="card">
      <h2>Crane utilization</h2>
      ${(D.cranes || []).map(function(c) {
        var u = c.u !== undefined ? c.u : c.utilization;
        return `<div style="display:flex;gap:10px;align-items:center;margin-bottom:6px">
          <span style="width:56px">${c.id}</span>
          <div style="flex:1">${bar(u)}</div>
          <span>${u}%</span>
        </div>`;
      }).join("")}
    </div>
    <div class="card">
      <h2>AI insights</h2>
      <div class="alert ok"><span>Demand forecast: 3 high-priority ships expected between 11:00 and 12:00. Keep QC-04 and QC-05 free.</span></div>
      <div class="alert"><span>Predictive maintenance: QC-06 boom wear is rising. Service within 48 hours.</span></div>
      <div class="alert"><span>Fuel: TRK-102 idles 14 min per trip. Reroute via gate 2.</span></div>
    </div>
  </div>
  <div class="card">
    <h2>Manual coordination vs PortSync</h2>
    ${tbl(["Metric", "Manual", "PortSync", "Change"], (k.comparisonTable || []).map(function(r) {
      return [r.metric, r.manual, r.portSync, pill(r.change, "ok")];
    }))}
    <p style="color:var(--mu)">Prototype figures are simulated. Traditional terminal systems record events; PortSync also recommends the next best action and tests what-if scenarios.</p>
  </div>`;
};

V.assistant = function() {
  return `<div class="card">
    <div class="chat" id="ch"></div>
    <div style="display:flex;gap:8px">
      <input id="ci" style="flex:1" placeholder="Ask: which berth is free? which ships are waiting?">
      <button class="btn" id="cs2">Send</button>
    </div>
  </div>`;
};

function chatDraw() {
  var ch = $("#ch");
  if (!ch) return;
  ch.innerHTML = chat.map(function(m) {
    return '<div class="m ' + (m[0] === "u" ? "u" : "") + '">' + m[1] + "</div>";
  }).join("");
  ch.scrollTop = 1e5;
}
