/* ==========================================================================
   PORTSYNC MULTI-ROLE DEPARTMENTAL DASHBOARDS (RBAC SUITE)
   ========================================================================== */

// Helper to escape HTML
function escH(s) {
  if (s == null) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 1. ===== CENTRAL ADMIN DASHBOARD (MAIN CONTROL CENTER) =====
V.admin = function () {
  var isLoaded = !!D._loaded;

  if (!isLoaded) {
    return `<div class="zone-dark">
      <div class="admin-shell">
        <div class="admin-header">
          <div>
            <h2 class="admin-title">Central Administrator Command Center</h2>
            <p class="admin-subtitle">Live terminal operations, berth windows, fleet readiness, and governance</p>
          </div>
          <div class="admin-header-actions">
            <button class="btn btn-secondary sm" data-a="openAddUserModal" ${(window.CURRENT_ROLE && window.CURRENT_ROLE !== 'admin' && window.CURRENT_ROLE !== 'super_admin') ? 'disabled title="Only admins can create accounts"' : ''}><span>+ Add Staff User</span></button>
            <button class="btn btn-primary sm" data-a="openAutopilotModal"><span>Simulation Autopilot</span></button>
          </div>
        </div>
        <div class="admin-kpi-strip">
          ${[1, 2, 3, 4, 5, 6].map(function () {
            return `<div class="admin-kpi-card">
              <div class="admin-skeleton" style="height:12px;width:65%"></div>
              <div class="admin-skeleton" style="height:28px;width:50%"></div>
              <div class="admin-skeleton" style="height:12px;width:80%"></div>
            </div>`;
          }).join("")}
        </div>
        <div class="admin-main-grid">
          <div class="admin-card"><div class="admin-skeleton" style="height:220px;width:100%"></div></div>
          <div class="admin-card"><div class="admin-skeleton" style="height:220px;width:100%"></div></div>
        </div>
        <div class="admin-card"><div class="admin-skeleton" style="height:180px;width:100%"></div></div>
      </div>
    </div>`;
  }

  var ships = D.ships || [];
  var docked = ships.filter(function (s) { return s.status === "Docked"; });
  var waitingVessels = waiting();
  var liveVessels = ships.filter(function (s) { return s.status !== "Departed"; }).sort(function (a, b) {
    if (a.status === "Docked" && b.status !== "Docked") return -1;
    if (a.status !== "Docked" && b.status === "Docked") return 1;
    return 0;
  });
  var departedVessels = ships.filter(function (s) { return s.status === "Departed"; });

  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var whStats = Selectors.getWarehouseStats();
  var berths = berthStats.list;
  var occupiedBerths = berths.filter(function (b) { return b.status === "Occupied"; });
  var berthOccPct = berthStats.occupancyPct;

  var cranes = craneStats.list;
  var activeCranes = cranes.filter(function (c) { return c.status === "Active"; });
  var idleCranes = cranes.filter(function (c) { return c.status === "Idle"; });
  var maintCranes = cranes.filter(function (c) { return c.status === "Maintenance"; });

  var vehicles = vehStats.list;
  var activeVehicles = vehicles.filter(function (v) { return v.status === "Loading" || v.status === "Moving"; });
  var drivers = D.drivers || [];
  var availDrivers = drivers.filter(function (d) { return (d.duty || d.status) === "Available"; });

  var conts = (D.conts || []).filter(function (c) { return c.direction !== "export"; });
  var transitConts = conts.filter(function (c) { return c.stage === 1 || c.stage === 2; });
  var wh = whStats.list;
  var yardUtilPct = whStats.avgUtilizationPct;

  var k = D.kpis || {};
  var healthScore = k.portHealthScore != null ? k.portHealthScore : (ST.health || 0);
  var hBand = healthBand(healthScore);
  var minMin = k.berthWindowMin || 5;
  var maxMin = k.berthWindowMax || 7;
  var minSec = minMin * 60;
  var maxSec = maxMin * 60;
  var windowsMap = k.berthWindows || {};

  // Health score breakdown for "Why?" tooltip (mirrors kpiService formula)
  var dockFlow = Math.max(0, Math.min(100, Math.round(100 - Math.abs(berthOccPct - 60) * 0.8)));
  var availVehCount = vehicles.filter(function (v) { return v.status === "Idle" || v.status === "Moving"; }).length;
  var fleetPct = vehicles.length ? Math.round((availVehCount / vehicles.length) * 100) : 100;
  var avgCraneHealth = cranes.length ? Math.round(cranes.reduce(function (a, c) { return a + (c.health || 0); }, 0) / cranes.length) : 90;
  var maxWhUtil = wh.length ? Math.max.apply(null, wh.map(function (w) { return w.utilization_pct || 0; })) : 0;
  var whHeadroom = Math.max(0, 100 - maxWhUtil);
  var healthWhy = "Dock flow " + dockFlow + "% (35%) · Fleet " + fleetPct + "% (25%) · Cranes " + avgCraneHealth + "% (20%) · Yard headroom " + whHeadroom + "% (20%)";

  // KPI statuses
  var shipsStatus = waitingVessels.length >= 3 ? "bd" : (waitingVessels.length > 0 ? "wa" : "ok");
  var berthStatus = (berthOccPct >= 100 && waitingVessels.length > 0) ? "bd" : (berthOccPct >= 75 ? "wa" : "ok");
  var craneStatus = maintCranes.length > 0 ? "bd" : ((activeCranes.length === 0 && docked.length > 0) ? "wa" : "ok");
  var truckStatus = (activeVehicles.length > 0 || docked.length === 0) ? "ok" : "wa";
  var yardStatus = yardUtilPct >= 90 ? "bd" : (yardUtilPct >= 75 ? "wa" : "ok");
  var healthStatus = hBand.cls;

  // Build de-duplicated, live-consistent Alerts list (max 6, sorted by severity)
  var alertList = [];
  var seenAlerts = {};
  var departedNames = departedVessels.map(function (s) { return (s.name || "").toLowerCase(); });
  var berthById = {};
  berths.forEach(function (b) { berthById[b.id] = b; });

  function addAlert(level, msg, timeStr, target) {
    var key = String(msg || "").trim().toLowerCase();
    if (!key || seenAlerts[key]) return;
    seenAlerts[key] = true;
    alertList.push({ level: level || "ok", message: msg, time: timeStr || "Live", target: target || "admin-berth-windows" });
  }

  // 1) Derive berth-window alerts directly from live docked vessels so they match the table 100%
  docked.forEach(function (s) {
    var win = windowsMap[s.berth_id] || berthById[s.berth_id];
    var dwellSec = win ? (win.dwell_seconds || 0) : 0;
    if (dwellSec > maxSec) {
      addAlert("bd", "Berth " + s.berth_id + " exceeded " + maxMin + "-min window (" + s.name + ")", formatDwell(dwellSec), "admin-berth-windows");
    } else if (dwellSec >= minSec) {
      addAlert("wa", "Berth " + s.berth_id + " approaching " + maxMin + "-min window (" + s.name + ")", formatDwell(dwellSec), "admin-berth-windows");
    }
  });

  // 2) Add remaining non-contradicting alerts from D.alerts
  (D.alerts || []).forEach(function (a) {
    var msg = String(a.message || "");
    var low = msg.toLowerCase();
    // Exclude any stale alert referencing a departed ship
    if (departedNames.some(function (dn) { return dn && low.indexOf(dn) !== -1; })) return;
    // Exclude stale berth window alerts that do not match a currently docked vessel
    if (low.indexOf("window") !== -1) {
      var matchesLive = docked.some(function (s) {
        return s.berth_id && low.indexOf(String(s.berth_id).toLowerCase()) !== -1 && low.indexOf(String(s.name || "").toLowerCase()) !== -1;
      });
      if (!matchesLive) return;
    }
    var target = "admin-berth-windows";
    if (/crane|truck|fuel|maint/i.test(msg)) target = "admin-details-panel|equipment";
    else if (/yard|warehouse|capacity|teu/i.test(msg)) target = "admin-details-panel|cargo";
    var timeStr = a.created_at ? String(a.created_at).slice(11, 16) : "Live";
    addAlert(a.level || "ok", msg, timeStr, target);
  });

  var sevRank = { bd: 0, wa: 1, ok: 2 };
  alertList.sort(function (a, b) { return (sevRank[a.level] ?? 3) - (sevRank[b.level] ?? 3); });
  var visibleAlerts = alertList.slice(0, 6);

  var validTabs = { equipment: true, cargo: true, users: true, audit: true };
  var activeTab = validTabs[window.ACTIVE_ADMIN_TAB] ? window.ACTIVE_ADMIN_TAB : "equipment";
  var viewAll = !!window.ADMIN_VIEW_ALL;
  var users = D.users || [];
  var auditLogs = D.auditLogs || [];
  var dispatches = D.disp || D.dispatches || [];

  function renderVesselRow(s, isCompleted) {
    var win = s.berth_id ? (windowsMap[s.berth_id] || berthById[s.berth_id]) : null;
    var dwellSec = win ? (win.dwell_seconds || 0) : 0;
    var pct = Math.min(100, Math.round((dwellSec / maxSec) * 100));
    var winCls = dwellSec > maxSec ? "bd" : (dwellSec >= minSec ? "wa" : "ok");
    var statusCls = s.status === "Docked" ? "ok" : (s.status === "Departed" ? "" : "wa");
    var prioCls = s.priority === "High" ? "bd" : (s.priority === "Medium" ? "wa" : "ok");

    var timeCell = "—";
    if (!isCompleted && s.status === "Docked" && s.berth_id) {
      timeCell = `<div class="admin-win-cell">
        <div class="admin-win-text">
          <span>${formatDwell(dwellSec)}</span>
          <span style="color:var(--text-dark-sec)">/ ${maxMin}m</span>
        </div>
        <div class="admin-win-track"><div class="admin-win-fill ${winCls}" style="width:${pct}%"></div></div>
      </div>`;
    } else if (!isCompleted && s.eta_min != null) {
      timeCell = `<span style="font-family:var(--font-mono);color:var(--text-dark-sec)">ETA ${escH(s.eta_min)}m</span>`;
    }

    return `<tr>
      <td><b>${escH(s.name)}</b></td>
      <td><span class="badge-tag ${prioCls}">${escH(s.priority || "Normal")}</span></td>
      <td><span style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(s.berth_id || "—")}</span></td>
      <td>${timeCell}</td>
      <td><span class="badge-tag ${statusCls}">${escH(s.status)}</span></td>
    </tr>`;
  }

  return `<div class="zone-dark">
    <div class="admin-shell">
      <!-- A. Header -->
      <div class="admin-header">
        <div>
          <h2 class="admin-title">Central Administrator Command Center</h2>
          <p class="admin-subtitle">Single-pane terminal oversight: live berth windows, synced alerts, fleet readiness, and governance</p>
        </div>
        <div class="admin-header-actions">
          <button class="btn btn-secondary sm" data-a="openAddUserModal" ${(window.CURRENT_ROLE && window.CURRENT_ROLE !== 'admin' && window.CURRENT_ROLE !== 'super_admin') ? 'disabled title="Only admins can create accounts"' : ''}><span>+ Add Staff User</span></button>
          <button class="btn btn-primary sm" data-a="openAutopilotModal"><span>Simulation Autopilot</span></button>
          <button class="btn btn-secondary sm" data-a="logout">${iconSvg("logOut", 14)} <span>Sign Out</span></button>
        </div>
      </div>

      <!-- B. 6-Card KPI Strip (1 row desktop, 3+3 tablet, 2 per row mobile) -->
      <div class="admin-kpi-strip">
        <button type="button" class="admin-kpi-card status-${shipsStatus}" data-a="adminFocus" data-i="admin-berth-windows">
          <div class="admin-kpi-label">Ships at port</div>
          <div class="admin-kpi-value-row">
            <span class="admin-kpi-value">${docked.length + waitingVessels.length}</span>
            <span class="admin-kpi-unit">vessels</span>
          </div>
          <div class="admin-kpi-sub">${docked.length} docked · ${waitingVessels.length} waiting</div>
        </button>

        <button type="button" class="admin-kpi-card status-${berthStatus}" data-a="adminFocus" data-i="admin-berth-windows">
          <div class="admin-kpi-label">Berth occupancy</div>
          <div class="admin-kpi-value-row">
            <span class="admin-kpi-value">${berthOccPct}%</span>
            <span class="admin-kpi-unit">occupied</span>
          </div>
          <div class="admin-kpi-sub">${occupiedBerths.length} of ${berths.length} berths in use</div>
        </button>

        <button type="button" class="admin-kpi-card status-${craneStatus}" data-a="adminFocus" data-i="admin-details-panel|equipment">
          <div class="admin-kpi-label">Cranes active</div>
          <div class="admin-kpi-value-row">
            <span class="admin-kpi-value">${activeCranes.length}/${cranes.length}</span>
            <span class="admin-kpi-unit">cranes</span>
          </div>
          <div class="admin-kpi-sub">${idleCranes.length} idle · ${maintCranes.length} maintenance</div>
        </button>

        <button type="button" class="admin-kpi-card status-${truckStatus}" data-a="adminFocus" data-i="admin-details-panel|equipment">
          <div class="admin-kpi-label">Trucks active</div>
          <div class="admin-kpi-value-row">
            <span class="admin-kpi-value">${activeVehicles.length}/${vehicles.length}</span>
            <span class="admin-kpi-unit">trucks</span>
          </div>
          <div class="admin-kpi-sub">${availDrivers.length} of ${drivers.length} drivers ready</div>
        </button>

        <button type="button" class="admin-kpi-card status-${yardStatus}" data-a="adminFocus" data-i="admin-details-panel|cargo">
          <div class="admin-kpi-label">Yard utilisation</div>
          <div class="admin-kpi-value-row">
            <span class="admin-kpi-value">${yardUtilPct}%</span>
            <span class="admin-kpi-unit">full</span>
          </div>
          <div class="admin-kpi-sub">${conts.length} TEU · ${transitConts.length} in transit</div>
        </button>

        <button type="button" class="admin-kpi-card status-${healthStatus}" data-a="adminFocus" data-i="admin-alerts" title="${escH(healthWhy)}">
          <div class="admin-kpi-label">
            <span>Port health score</span>
            <span class="admin-why-wrap">
              <span class="admin-why-pill">Why?</span>
              <span class="admin-why-tip">${escH(healthWhy)}</span>
            </span>
          </div>
          <div class="admin-kpi-value-row">
            <span class="admin-kpi-value">${healthScore}</span>
            <span class="admin-kpi-unit">/ 100</span>
          </div>
          <div class="admin-kpi-sub">${escH(hBand.band)} operational health</div>
        </button>
      </div>

      <!-- C. Two-Column Main Area (65% Berth Windows / 35% Alerts) -->
      <div class="admin-main-grid">
        <section id="admin-berth-windows" class="admin-card">
          <div class="admin-section-header">
            <h3 class="admin-section-title">Berth windows</h3>
            <span style="font-size:12px;color:var(--text-dark-sec)">Target ${minMin}–${maxMin} min turnaround</span>
          </div>
          ${liveVessels.length ? `
            <div class="admin-table-wrap">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Vessel</th>
                    <th>Priority</th>
                    <th>Berth</th>
                    <th>Time in window vs ${maxMin} min</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${liveVessels.map(function (s) { return renderVesselRow(s, false); }).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="admin-empty">No data — no active vessels at port.</div>`}

          ${departedVessels.length ? `
            <details class="admin-completed">
              <summary>Completed (${departedVessels.length} departed)</summary>
              <div class="admin-table-wrap" style="margin-top:8px">
                <table class="admin-table">
                  <tbody>
                    ${departedVessels.map(function (s) { return renderVesselRow(s, true); }).join("")}
                  </tbody>
                </table>
              </div>
            </details>
          ` : ""}
        </section>

        <section id="admin-alerts" class="admin-card">
          <div class="admin-section-header">
            <h3 class="admin-section-title">Alerts</h3>
            <span style="font-size:12px;color:var(--text-dark-sec)">${visibleAlerts.length} active</span>
          </div>
          ${visibleAlerts.length ? `
            <div class="admin-alert-list">
              ${visibleAlerts.map(function (a) {
                var badgeCls = a.level === "bd" ? "bd" : (a.level === "wa" ? "wa" : "admin-badge-info");
                var sevLabel = a.level === "bd" ? "Critical" : (a.level === "wa" ? "Watch" : "Info");
                return `<div class="admin-alert-item">
                  <span class="badge-tag ${badgeCls}">${sevLabel}</span>
                  <div style="min-width:0">
                    <div class="admin-alert-msg" title="${escH(a.message)}">${escH(a.message)}</div>
                    <div class="admin-alert-meta">${escH(a.time)}</div>
                  </div>
                  <button type="button" class="btn btn-tertiary sm" data-a="adminFocus" data-i="${escH(a.target)}">View</button>
                </div>`;
              }).join("")}
            </div>
          ` : `<div class="admin-empty">No data — all systems within normal thresholds.</div>`}
        </section>
      </div>

      <!-- D. Single Bottom Tabbed Panel (5-row summaries + View all) -->
      <section id="admin-details-panel" class="admin-card">
        <div class="admin-tab-bar">
          <div class="admin-tab-group">
            <button type="button" class="btn ${activeTab === 'equipment' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="equipment">Equipment (${cranes.length + vehicles.length})</button>
            <button type="button" class="btn ${activeTab === 'cargo' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="cargo">Yard &amp; Cargo (${wh.length + dispatches.length})</button>
            <button type="button" class="btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="users">Staff (${users.length})</button>
            <button type="button" class="btn ${activeTab === 'audit' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="audit">Audit Logs (${auditLogs.length})</button>
          </div>
          <div>
            ${activeTab === 'equipment' ? `<a href="#equipment" class="btn btn-tertiary sm">View all →</a>` : ""}
            ${activeTab === 'cargo' ? `<a href="#yard" class="btn btn-tertiary sm">View all →</a>` : ""}
            ${activeTab === 'users' ? `<button type="button" class="btn btn-tertiary sm" data-a="toggleAdminViewAll">${viewAll ? "Show 5" : "View all (" + users.length + ")"}</button>` : ""}
            ${activeTab === 'audit' ? `<button type="button" class="btn btn-tertiary sm" data-a="toggleAdminViewAll">${viewAll ? "Show 5" : "View all (" + auditLogs.length + ")"}</button>` : ""}
          </div>
        </div>

        ${activeTab === 'equipment' ? `
          ${(cranes.length || vehicles.length) ? `
            <div class="admin-table-wrap">
              <table class="admin-table">
                <thead>
                  <tr><th>Asset ID</th><th>Category</th><th>Status</th><th>Health / Fuel</th><th>Utilisation / Distance</th></tr>
                </thead>
                <tbody>
                  ${cranes.map(function (c) {
                    return { id: c.id, cat: "Quay Crane", status: c.status, metric: (c.health ?? 0) + "% health", extra: (c.utilization ?? 0) + "% util" };
                  }).concat(vehicles.map(function (v) {
                    return { id: v.id, cat: "Haul Truck", status: v.status, metric: Math.round(v.fuel_pct ?? 0) + "% fuel", extra: (v.distance_km ?? 0) + " km" };
                  })).slice(0, 5).map(function (row) {
                    var sCls = (row.status === "Active" || row.status === "Moving") ? "ok" : (row.status === "Maintenance" ? "bd" : "wa");
                    return `<tr>
                      <td><b>${escH(row.id)}</b></td>
                      <td>${escH(row.cat)}</td>
                      <td><span class="badge-tag ${sCls}">${escH(row.status)}</span></td>
                      <td style="font-family:var(--font-mono)">${escH(row.metric)}</td>
                      <td style="font-family:var(--font-mono);color:var(--text-dark-sec)">${escH(row.extra)}</td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="admin-empty">No data — no equipment records available.</div>`}
        ` : ""}

        ${activeTab === 'cargo' ? `
          ${(wh.length || dispatches.length) ? `
            <div class="admin-table-wrap">
              <table class="admin-table">
                <thead>
                  <tr><th>Zone / Dispatch</th><th>Type</th><th>Load / Units</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${wh.map(function (w) {
                    var u = Math.round(w.utilization_pct || 0);
                    var wCls = u >= 90 ? "bd" : (u >= 75 ? "wa" : "ok");
                    return { name: w.name || w.id, type: w.type || "Warehouse", load: u + "% full (" + (w.capacity_units || 50) + " cap)", status: u >= 90 ? "Near capacity" : "Normal", cls: wCls };
                  }).concat(dispatches.map(function (dp) {
                    var dCls = dp.status === "Completed" ? "ok" : "wa";
                    return { name: dp.id + " · " + (dp.destination || ""), type: dp.mode || "Dispatch", load: (dp.container_count || 0) + " TEU", status: dp.status || "Scheduled", cls: dCls };
                  })).slice(0, 5).map(function (row) {
                    return `<tr>
                      <td><b>${escH(row.name)}</b></td>
                      <td>${escH(row.type)}</td>
                      <td style="font-family:var(--font-mono)">${escH(row.load)}</td>
                      <td><span class="badge-tag ${row.cls}">${escH(row.status)}</span></td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="admin-empty">No data — no yard or dispatch records available.</div>`}
        ` : ""}

        ${activeTab === 'users' ? `
          ${users.length ? `
            <div class="admin-table-wrap">
              <table class="admin-table">
                <thead>
                  <tr><th>Name</th><th>Username</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  ${(viewAll ? users : users.slice(0, 5)).map(function (u) {
                    return `<tr>
                      <td><b>${escH(u.full_name || u.username)}</b></td>
                      <td style="font-family:var(--font-mono)">${escH(u.username)}</td>
                      <td><span class="badge-tag admin-badge-info">${escH(String(u.role || "").replace(/_/g, " "))}</span></td>
                      <td>${escH(u.department || "—")}</td>
                      <td><span class="badge-tag ${u.status === 'Active' ? 'ok' : 'bd'}">${escH(u.status || "Active")}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                          <button type="button" class="btn btn-secondary sm" data-a="switchRoleTo" data-i="${escH(u.role)}" ${u.status === 'Suspended' ? 'disabled title="Account is suspended"' : ''}>Login As</button>
                          <button type="button" class="btn btn-tertiary sm" data-a="toggleUserStatus" data-i="${escH(u.id)}" ${(window.AUTH_USER && String(window.AUTH_USER.id) === String(u.id)) ? 'disabled title="Cannot suspend active account"' : ''}>${u.status === 'Active' ? 'Suspend' : 'Activate'}</button>
                        </div>
                      </td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="admin-empty">No data — sign in with an administrator account or add a staff user to view directory.</div>`}
        ` : ""}

        ${activeTab === 'audit' ? `
          ${auditLogs.length ? `
            <div class="admin-table-wrap">
              <table class="admin-table">
                <thead>
                  <tr><th>Time</th><th>User</th><th>Action</th><th>Resource</th><th>Details</th></tr>
                </thead>
                <tbody>
                  ${(viewAll ? auditLogs : auditLogs.slice(0, 5)).map(function (log) {
                    return `<tr>
                      <td style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(log.created_at ? log.created_at.slice(11, 19) : "—")}</td>
                      <td><b>${escH(log.username || "system")}</b></td>
                      <td style="font-family:var(--font-mono)">${escH(log.action)}</td>
                      <td style="font-family:var(--font-mono);color:var(--text-dark-sec)">${escH(log.resource || "—")}</td>
                      <td>${escH(log.details || "—")}</td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="admin-empty">No data — no audit log entries loaded yet.</div>`}
        ` : ""}
      </section>
    </div>
  </div>`;
};

// 2. ===== PORT MANAGER DASHBOARD =====
V.portManager = function () {
  var ships = D.ships || [];
  var berths = D.berths || [];
  var cranes = D.cranes || [];
  var waitingVessels = waiting();
  var k = D.kpis || { avgTurnaround: 5.8, portHealthScore: 84 };

  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("building", 20)} <span>Port Manager Console</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">High-level operational throughput, berth window compliance, congestion relief</p>
      </div>
      <div style="display:flex;gap:10px">
        <a href="#allocation" class="btn btn-primary sm"><span>Review Resource Allocations (${waitingVessels.length})</span></a>
        <a href="#pulse" class="btn btn-secondary sm"><span>Operations Pulse</span></a>
      </div>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Port Congestion</div>
          <div style="font-size:26px;font-weight:600;color:var(--status-ok)">Low (Normal)</div>
          <div style="font-size:11px;color:var(--text-dark-sec)">${waitingVessels.length} vessels in queue</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Avg Turnaround</div>
          <div style="font-size:26px;font-weight:600;color:var(--status-ok)">${k.avgTurnaround || '5.8'}m</div>
          <div style="font-size:11px;color:var(--live-cyan)">Strict 5–7 min window target</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Berth Utilization</div>
          <div style="font-size:26px;font-weight:600;color:var(--text-primary)">${Math.round((berths.filter(function (b) { return b.status === 'Occupied'; }).length / berths.length) * 100)}%</div>
          <div style="font-size:11px;color:var(--status-ok)">2 of 4 berths active</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Composite Health</div>
          <div style="font-size:26px;font-weight:600;color:var(--status-ok)">${k.portHealthScore || 88} / 100</div>
          <div style="font-size:11px;color:var(--status-ok)">Operational</div>
        </div>
      </div>
    </div>

    <div class="grid-12">
      <div class="col-7">
        <div class="panel-dark">
          <div class="panel-header">
            <h3><span>Pending Ship Allocation Requests</span></h3>
          </div>
          ${waitingVessels.length ? `
            <div style="overflow-x:auto">
              <table class="port-table">
                <thead>
                  <tr><th>Ship</th><th>Manifest</th><th>Priority</th><th>Action</th></tr>
                </thead>
                <tbody>
                  ${waitingVessels.map(function (s) {
    return `<tr>
                      <td><b>${escH(s.name || s.n)}</b></td>
                      <td>${nbox(s.name || s.n)} containers</td>
                      <td><span class="badge-tag ok">${escH(s.priority || 'Medium')}</span></td>
                      <td><a href="#allocation" class="btn btn-primary sm" data-a="pickShip" data-i="${escH(s.name || s.n)}">Authorize Berth</a></td>
                    </tr>`;
  }).join("")}
                </tbody>
              </table>
            </div>
          ` : '<p style="color:var(--text-dark-sec);padding:14px;text-align:center">All approaching vessels have been successfully allocated to berths.</p>'}
        </div>
      </div>

      <div class="col-5">
        <div class="panel-dark">
          <div class="panel-header">
            <h3><span>Departmental Readiness</span></h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Harbour & Radar:</span><b style="color:var(--status-ok)">100% Ready</b></div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Quayside Berths:</span><b style="color:var(--status-ok)">75% Available</b></div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Quay Cranes:</span><b style="color:var(--status-ok)">92% Operational</b></div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Internal Haulage Fleet:</span><b style="color:var(--status-ok)">94% Health</b></div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Intermodal Rail Slots:</span><b style="color:var(--status-ok)">Open</b></div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 3. ===== SHIP OPERATIONS DASHBOARD =====
V.shipOps = function () {
  var ships = D.ships || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("ship", 20)} <span>Ship Operations Officer Dashboard</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Vessel manifests, outer anchorage arrivals, radar telemetry, and berthing authorizations</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        <span>+ Register Incoming Ship</span>
      </button>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Vessel Traffic Control</span></h3>
      </div>
      <div style="overflow-x:auto">
        <table class="port-table">
          <thead>
            <tr>
              <th>Vessel Name</th>
              <th>Type</th>
              <th>Priority</th>
              <th>Radar ETA</th>
              <th>Assigned Berth</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${ships.map(function (s) {
    return `<tr>
                <td><b>${escH(s.name)}</b></td>
                <td>${escH(s.cargo_type)}</td>
                <td><span class="badge-tag ${s.priority === 'High' ? 'bd' : 'ok'}">${escH(s.priority)}</span></td>
                <td style="font-family:var(--font-mono);color:var(--live-cyan)">${s.eta_min ? s.eta_min + 'm' : 'Arrived'}</td>
                <td><b style="color:var(--live-cyan)">${escH(s.berth_id || 'Unassigned')}</b></td>
                <td><span class="badge-tag ${s.status === 'Docked' ? 'ok' : (s.status === 'Departed' ? '' : 'wa')}">${escH(s.status)}</span></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    ${s.status === 'Approaching' ? `
                      <button class="btn btn-secondary sm" data-a="arr" data-i="${escH(s.name)}">Signal Arrival</button>
                    ` : ''}
                    ${s.status === 'Waiting approval' ? `
                      <a href="#allocation" class="btn btn-primary sm" data-a="pickShip" data-i="${escH(s.name)}">Request Berth</a>
                    ` : ''}
                    ${s.status === 'Docked' ? `
                      <button class="btn btn-secondary sm" data-a="dep" data-i="${escH(s.name)}">Clear Departure</button>
                    ` : ''}
                  </div>
                </td>
              </tr>`;
  }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
};

// 4. ===== BERTH MANAGEMENT DASHBOARD =====
V.berthManager = function () {
  var berths = D.berths || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("anchor", 20)} <span>Berth Operations & Turnaround Management</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Strict 5–7 minute quayside countdown timers, water draft compatibility (16m), double-booking prevention</p>
      </div>
      <a href="#allocation" class="btn btn-primary sm"><span>Allocation Desk</span></a>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      ${berths.map(function (b) {
    var isOccupied = b.status === 'Occupied';
    var isMaint = b.status === 'Maintenance';
    return `<div class="col-3">
          <div class="panel-dark" style="border-top:3px solid ${isOccupied ? 'var(--status-warning)' : (isMaint ? 'var(--status-danger)' : 'var(--status-ok)')}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <h3 style="margin:0;font-size:18px;color:var(--text-primary)">Berth ${escH(b.id)}</h3>
              <span class="badge-tag ${isOccupied ? 'wa' : (isMaint ? 'bd' : 'ok')}">${escH(b.status)}</span>
            </div>
            <div style="margin:12px 0">
              <div style="font-size:11.5px;color:var(--text-dark-sec)">Docked Ship:</div>
              <div style="font-size:15px;font-weight:700;color:var(--text-primary)">${escH(b.ship_id || 'None (Vacant)')}</div>
            </div>
            <div style="margin-bottom:14px;background:var(--surface-subtle);padding:8px;border-radius:var(--radius-sm)">
              <div style="font-size:11px;color:var(--text-dark-sec)">Turnaround Window:</div>
              <b style="font-family:var(--font-mono);color:${isOccupied ? 'var(--status-ok)' : 'var(--text-dark-mu)'}">
                ${isOccupied ? '3m 42s elapsed / 7m limit' : 'Ready for docking'}
              </b>
            </div>
            <button class="btn btn-secondary sm" style="width:100%" data-a="tb" data-i="${escH(b.id)}">
              <span>Toggle Status (Vacant / Maint)</span>
            </button>
          </div>
        </div>`;
  }).join("")}
    </div>
  </div>`;
};

// 5. ===== CRANE OPERATOR DASHBOARD =====
V.craneOperator = function () {
  var cranes = D.cranes || [];
  var myCrane = cranes[0] || { id: 'QC-01', status: 'Active', health: 94 };
  var craneTasks = D.craneTasks || [];
  var activeTask = craneTasks.find(function (t) { return t.crane_id === myCrane.id && t.status !== 'Completed'; })
                || craneTasks.find(function (t) { return t.status !== 'Completed'; })
                || null;

  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("construction", 20)} <span>Crane Operator Cabin Console</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Quayside container discharge hoist controls, container cycle counter, equipment health</p>
      </div>
      <div class="live-pill"><span class="live-pulse-dot"></span><span>Cabin Telemetry Connected</span></div>
    </div>

    <div class="grid-12">
      <div class="col-8">
        <div class="panel-dark" style="margin-bottom:16px">
          <div class="panel-header">
            <h3><span>Current Quayside Hoist Task: Crane ${escH(myCrane.id)}</span></h3>
            <span class="badge-tag ok">Status: ${escH(myCrane.status)}</span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-around;flex-wrap:wrap;gap:16px;background:var(--surface-subtle);border:1px solid var(--border-subtle);padding:20px;border-radius:var(--radius-md);margin-bottom:20px">
            <div style="text-align:center">
              <div style="font-size:12px;color:var(--text-dark-sec)">Discharged Containers</div>
              <div style="font-size:42px;font-weight:600;color:var(--live-cyan);font-family:var(--font-mono)">6 <span style="font-size:20px;color:var(--text-dark-sec)">/ 8</span></div>
            </div>
            <div style="text-align:center">
              <div style="font-size:12px;color:var(--text-dark-sec)">Hoist Motor Health</div>
              <div style="font-size:32px;font-weight:600;color:var(--status-ok)">${myCrane.health}%</div>
            </div>
            <div style="text-align:center">
              <div style="font-size:12px;color:var(--text-dark-sec)">Current Vessel</div>
              <div style="font-size:20px;font-weight:600;color:var(--text-primary)">MV Kaveri (B1)</div>
            </div>
          </div>

          <!-- Large High-Visibility Operational Buttons -->
          <div style="display:flex;gap:12px;flex-wrap:wrap">
            <button class="btn btn-primary lg" style="flex:1;min-width:200px;height:48px;font-size:15px" data-a="craneIncrementContainer" data-i="${escH(activeTask ? activeTask.id : '')}" ${!activeTask ? 'disabled title="No active task"' : ''}>
              ${iconSvg("checkCircle", 17)} <span>Hoist Container Complete (+1)</span>
            </button>
            <button class="btn btn-secondary lg" style="flex:1;min-width:160px;height:48px" data-a="tc" data-i="${escH(myCrane.id)}">
              <span>Pause / Idle Crane</span>
            </button>
            <button class="btn btn-danger lg" style="height:48px" data-a="craneReportBreakdown" data-i="${escH(myCrane.id)}">
              ${iconSvg("alertTriangle", 16)} <span>Report Fault</span>
            </button>
          </div>
        </div>

        <div class="panel-dark">
          <div class="panel-header">
            <h3><span>Crane Tasks Assigned</span></h3>
          </div>
          <div style="overflow-x:auto">
          <table class="port-table">
            <thead>
              <tr><th>Task ID</th><th>Crane</th><th>Ship</th><th>Progress</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${craneTasks.map(function (t) {
    return `<tr>
                  <td style="font-family:var(--font-mono)">${escH(t.id)}</td>
                  <td><b>${escH(t.crane_id)}</b></td>
                  <td>${escH(t.ship_name)} (Berth ${escH(t.berth_id)})</td>
                  <td><b>${t.containers_completed} / ${t.containers_target}</b> containers</td>
                  <td><span class="badge-tag ${t.status === 'Completed' ? 'ok' : 'wa'}">${escH(t.status)}</span></td>
                </tr>`;
  }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="col-4">
        <div class="panel-dark">
          <div class="panel-header">
            <h3><span>Crane Fleet Overview</span></h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            ${cranes.map(function (c) {
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--surface-subtle);border-radius:var(--radius-sm)">
                <div>
                  <b style="color:var(--text-primary)">${escH(c.id)}</b>
                  <div style="font-size:11px;color:var(--text-dark-sec)">Health: ${c.health}%</div>
                </div>
                <span class="badge-tag ${c.status === 'Active' ? 'ok' : 'wa'}">${escH(c.status)}</span>
              </div>`;
  }).join("")}
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 6. ===== TRUCK DRIVER DASHBOARD (MOBILE-FIRST) =====
V.truckDriver = function () {
  var currentUser = window.AUTH_USER || { full_name: 'Ravi Patil', id: 'USR-007' };
  var targetDriver = currentUser.full_name || 'Ravi Patil';
  var trips = (D.driverTrips || []).filter(function (t) {
    return t.driver_name && t.driver_name.toLowerCase() === targetDriver.toLowerCase();
  });
  var readyQueueCount = (D.conts || []).filter(function (c) {
    return c.direction !== 'export' && c.stage === 1 && !c.assigned_driver_name;
  }).length;
  var activeTrip = trips[0] || {
    id: 'TRP-101',
    driver_name: 'Ravi Patil',
    vehicle_id: 'TRK-101',
    container_id: 'MVKU1001',
    pickup_location: 'Berth B1 (Quayside)',
    dropoff_location: 'Warehouse W1 (General Block)',
    status: 'In Transit'
  };

  var stages = ['Assigned', 'Accepted', 'Pickup Started', 'Container Loaded', 'In Transit', 'Arrived', 'Delivered'];
  var currentIdx = stages.indexOf(activeTrip.status);
  if (currentIdx === -1) currentIdx = 4;
  var nextStage = stages[Math.min(currentIdx + 1, stages.length - 1)];

  return `<div class="zone-dark" style="max-width:700px;margin:0 auto;padding:12px">
    <!-- Mobile Driver Header -->
    <div style="background:var(--card-bg);border:1px solid var(--border-subtle);border-radius:var(--radius-lg);padding:18px;margin-bottom:14px;box-shadow:var(--card-shadow)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div>
          <span style="font-size:12px;color:var(--accent);font-weight:600">Driver Haulage Console</span>
          <h2 style="margin:2px 0 0 0;font-size:22px;font-weight:600;color:var(--text-primary)">${escH(currentUser.full_name || 'Ravi Patil')}</h2>
          <div style="font-size:12.5px;color:var(--text-secondary)">Vehicle: <b style="color:var(--accent)">${escH(activeTrip.vehicle_id)}</b> · Fuel 82% · Duty: Fit for Shift</div>
        </div>
        <div style="width:46px;height:46px;border-radius:50%;background:var(--surface-subtle);border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:center;color:var(--accent);flex-shrink:0">
          ${iconSvg("truck", 22)}
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px solid var(--border-subtle)">
        <a href="#driver" class="btn btn-primary sm">${iconSvg("container", 14)} <span>Transfer Manifest Queue (${readyQueueCount} ready)</span></a>
        ${window.AUTH_TOKEN ? `<button type="button" class="btn btn-secondary sm" data-a="logout">${iconSvg("logOut", 14)} <span>Sign Out</span></button>` : ''}
      </div>
    </div>

    <!-- Active Delivery Task Card -->
    <div class="panel-dark" style="margin-bottom:14px">
      <div class="panel-header" style="margin-bottom:12px">
        <h3><span>Active Delivery Mission: ${escH(activeTrip.id)}</span></h3>
        <span class="badge-tag ok">${escH(activeTrip.status)}</span>
      </div>

      <!-- Route Stepper -->
      <div style="background:var(--surface-subtle);border:1px solid var(--border-subtle);padding:14px;border-radius:var(--radius-md);margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
          <div>
            <div style="font-size:11.5px;color:var(--text-secondary)">Pickup location</div>
            <b style="font-size:14px;color:var(--text-primary)">${escH(activeTrip.pickup_location)}</b>
          </div>
          <div style="text-align:right">
            <div style="font-size:11.5px;color:var(--text-secondary)">Delivery location</div>
            <b style="font-size:14px;color:var(--accent)">${escH(activeTrip.dropoff_location)}</b>
          </div>
        </div>
        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:4px">
          Container ID: <b style="color:var(--text-primary);font-family:var(--font-mono)">${escH(activeTrip.container_id)}</b>
        </div>
      </div>

      <!-- 7-Stage Workflow Progress Stepper -->
      <div style="margin-bottom:18px">
        <div style="font-size:12px;font-weight:500;color:var(--text-secondary);margin-bottom:6px">Mission status progression</div>
        <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:6px">
          ${stages.map(function (st, idx) {
    var isDone = idx <= currentIdx;
    var isCurrent = idx === currentIdx;
    return `<div style="flex:1;min-width:60px;text-align:center;padding:6px 4px;border-radius:4px;background:${isCurrent ? 'var(--accent)' : (isDone ? 'var(--status-ok-bg)' : 'var(--surface-subtle)')};border:1px solid ${isCurrent ? 'var(--accent)' : (isDone ? 'rgba(39,132,90,0.3)' : 'var(--border-subtle)')}">
              <span style="font-size:10.5px;font-weight:500;color:${isCurrent ? '#fff' : (isDone ? 'var(--status-ok)' : 'var(--text-secondary)')};display:block;white-space:nowrap">${escH(st)}</span>
            </div>`;
  }).join("")}
        </div>
      </div>

      <!-- Driver Action Buttons -->
      ${activeTrip.status !== 'Delivered' ? `
        <button class="btn btn-primary lg" style="width:100%;height:48px;font-size:15px;margin-bottom:10px" data-a="advanceDriverTrip" data-i="${escH(activeTrip.id)}" data-next="${escH(nextStage)}">
          ${iconSvg("arrowRight", 17)} <span>Advance Status to: "${escH(nextStage)}"</span>
        </button>
      ` : `
        <div style="text-align:center;padding:12px;background:var(--status-ok-bg);border:1px solid var(--status-ok);border-radius:var(--radius-md);color:var(--status-ok);font-weight:600;margin-bottom:10px;display:flex;align-items:center;justify-content:center;gap:6px">
          ${iconSvg("checkCircle", 16)} <span>Delivery Completed &amp; Verified</span>
        </div>
      `}

      <div style="display:flex;gap:10px">
        <button class="btn btn-secondary sm" style="flex:1" data-a="driverReportDelay" data-i="${escH(activeTrip.id)}">
          <span>Report Road Delay</span>
        </button>
        <button class="btn btn-secondary sm" style="flex:1" data-a="driverReportBreakdown" data-i="${escH(activeTrip.vehicle_id)}">
          <span>Report Vehicle Issue</span>
        </button>
      </div>
    </div>

    <!-- Prior Assigned Deliveries -->
    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Your Assigned Deliveries</span></h3>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${trips.map(function (t) {
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--surface-subtle);border-radius:var(--radius-sm);border:1px solid var(--fjord-line)">
            <div>
              <b style="color:var(--text-primary)">${escH(t.id)} · ${escH(t.container_id)}</b>
              <div style="font-size:11.5px;color:var(--text-dark-sec)">To: ${escH(t.dropoff_location)}</div>
            </div>
            <span class="badge-tag ${t.status === 'Delivered' ? 'ok' : 'wa'}">${escH(t.status)}</span>
          </div>`;
  }).join("")}
      </div>
    </div>
  </div>`;
};

// 7. ===== FLEET MANAGER DASHBOARD =====
V.fleetManager = function () {
  var vehicles = D.vehicles || [];
  var drivers = D.drivers || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("truck", 20)} <span>Fleet Logistics Manager</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Terminal haulage trucks, diesel refueling, maintenance inspection, driver assignments</p>
      </div>
      <a href="#equipment" class="btn btn-secondary sm">Equipment Fleet</a>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Terminal Vehicle Fleet Telemetry (TRK-101 to TRK-108)</span></h3>
      </div>
      <div style="overflow-x:auto">
        <table class="port-table">
          <thead>
            <tr>
              <th>Vehicle ID</th>
              <th>Diesel Fuel Level</th>
              <th>Engine Health</th>
              <th>Distance Today</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${vehicles.map(function (v) {
    return `<tr>
                <td><b>${escH(v.id)}</b></td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px">
                    <div style="width:80px;height:6px;background:var(--border-subtle);border-radius:3px;overflow:hidden">
                      <div style="height:100%;width:${v.fuel_pct}%;background:${v.fuel_pct < 30 ? 'var(--status-danger)' : 'var(--status-ok)'}"></div>
                    </div>
                    <b>${Math.round(v.fuel_pct)}%</b>
                  </div>
                </td>
                <td><span style="color:${v.health_pct < 70 ? 'var(--status-warning)' : 'var(--status-ok)'}">${v.health_pct}%</span></td>
                <td style="font-family:var(--font-mono)">${v.distance_km || 1.2} km</td>
                <td><span class="badge-tag ${v.status === 'Loading' || v.status === 'Moving' ? 'wa' : 'ok'}">${escH(v.status)}</span></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn btn-secondary sm" data-a="rf" data-i="${escH(v.id)}">Refuel 100%</button>
                    <button class="btn btn-secondary sm" data-a="tt" data-i="${escH(v.id)}">Toggle Service</button>
                  </div>
                </td>
              </tr>`;
  }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
};

// 8. ===== WAREHOUSE MANAGER DASHBOARD =====
V.warehouseManager = function () {
  var whStats = Selectors.getWarehouseStats();
  var wh = whStats.list;
  var conts = (D.conts || []).filter(function (c) { return c.direction !== "export"; });
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("warehouse", 20)} <span>Warehouse &amp; Container Yard Manager</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Yard block allocation, cold storage reefer capacity, customs inspection holds</p>
      </div>
      <a href="#yard" class="btn btn-primary sm"><span>Interactive Yard Stacking</span></a>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      ${wh.map(function (w) {
    var pct = w.utilization_pct;
    var isHigh = pct >= 85;
    return `<div class="col-4">
          <div class="panel-dark" style="border-top:3px solid ${isHigh ? 'var(--status-danger)' : 'var(--status-ok)'}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <h3 style="margin:0;font-size:16px;color:var(--text-primary)">${escH(w.name)}</h3>
              <span class="badge-tag ${isHigh ? 'bd' : 'ok'}">${escH(w.type || 'General')}</span>
            </div>
            <div style="font-size:28px;font-weight:600;color:var(--text-primary);margin:8px 0">${pct}% <span style="font-size:12px;color:var(--text-dark-sec)">utilized</span></div>
            <div style="width:100%;height:8px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:4px;overflow:hidden;margin-bottom:10px">
              <div style="height:100%;width:${pct}%;background:${isHigh ? 'var(--status-danger)' : 'var(--electric-blue)'}"></div>
            </div>
            <div style="font-size:11.5px;color:var(--text-dark-sec)">Capacity: ${w.used_units} / ${w.capacity_units} units</div>
          </div>
        </div>`;
  }).join("")}
    </div>
  </div>`;
};

// 9. ===== DISPATCH MANAGER DASHBOARD =====
V.dispatchManager = function () {
  var disp = D.disp || D.dispatches || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("route", 20)} <span>Intermodal Outbound Dispatch Hub</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Dedicated rail corridors (Delhi ICD / Ahmedabad) and expressway road links (Pune / Nashik)</p>
      </div>
      <button class="btn btn-primary sm" data-a="openDispatchModal">
        <span>+ Schedule New Outbound Convoy</span>
      </button>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Active Outbound Dispatch Orders</span></h3>
      </div>
      <div style="overflow-x:auto">
      <table class="port-table">
        <thead>
          <tr>
            <th>Dispatch ID</th>
            <th>Mode</th>
            <th>Destination</th>
            <th>Departure Time</th>
            <th>Container Count</th>
            <th>Status</th>
            <th>Gate Clearance</th>
          </tr>
        </thead>
        <tbody>
          ${disp.map(function (d) {
    return `<tr>
              <td style="font-family:var(--font-mono);font-weight:700">${escH(d.id)}</td>
              <td><b>${escH(d.mode || d.m)}</b></td>
              <td>${escH(d.destination || d.to)}</td>
              <td style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(d.departs_at || d.t)}</td>
              <td>${d.container_count || d.n} containers</td>
              <td><span class="badge-tag ${d.status === 'Departed' ? 'ok' : 'wa'}">${escH(d.status || d.st)}</span></td>
              <td>
                ${d.status !== 'Departed' ? `
                  <button class="btn btn-secondary sm" data-a="departDisp" data-i="${escH(d.id)}">
                    <span>Authorize Gate Out</span>
                  </button>
                ` : `<span style="font-size:11px;color:var(--status-ok);display:inline-flex;align-items:center;gap:4px">${iconSvg("checkCircle", 13)} <span>Cleared Out</span></span>`}
              </td>
            </tr>`;
  }).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
};

// 10. ===== MAINTENANCE ENGINEER DASHBOARD =====
V.maintenance = function () {
  var maint = D.maintenance || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("wrench", 20)} <span>Equipment Engineering &amp; Maintenance</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Breakdown work orders, crane hoist sensor servicing, truck diagnostics, return-to-service signoff</p>
      </div>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Open Equipment Service Orders</span></h3>
      </div>
      <div style="overflow-x:auto">
      <table class="port-table">
        <thead>
          <tr>
            <th>Asset ID</th>
            <th>Reported Issue</th>
            <th>Scheduled Time</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${maint.map(function (m) {
    return `<tr>
              <td><b style="color:var(--text-primary)">${escH(m.asset_id)}</b></td>
              <td>${escH(m.task)}</td>
              <td style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(m.scheduled_for)}</td>
              <td><span class="badge-tag ${m.done ? 'ok' : 'bd'}">${m.done ? 'Completed' : 'Pending Repair'}</span></td>
              <td>
                ${!m.done ? `
                  <button class="btn btn-primary sm" data-a="rm" data-i="${escH(m.id)}">Signoff Repair</button>
                ` : '<span style="color:var(--status-ok)">Certified Safe</span>'}
              </td>
            </tr>`;
  }).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
};

// 11. ===== AI OPERATIONS ANALYST DASHBOARD =====
V.aiAnalyst = function () {
  var k = D.kpis || { avgTurnaround: 5.8, portHealthScore: 88 };
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("chart", 20)} <span>AI Operations Analyst &amp; Simulation Lab</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Predictive multi-factor analytics, explainable heuristics, what-if stress testing sandbox</p>
      </div>
      <a href="#insights" class="btn btn-secondary sm"><span>Analytics Charts</span></a>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      <div class="col-4">
        <div class="panel-dark">
          <div class="metric-label">Explainable Allocation Accuracy</div>
          <div style="font-size:28px;font-weight:600;color:var(--status-ok)">98.4%</div>
          <div style="font-size:11.5px;color:var(--text-dark-sec)">Allocation constraint compliance</div>
        </div>
      </div>
      <div class="col-4">
        <div class="panel-dark">
          <div class="metric-label">Quayside Dwell Reduction</div>
          <div style="font-size:28px;font-weight:600;color:var(--live-cyan)">-46%</div>
          <div style="font-size:11.5px;color:var(--text-dark-sec)">Compared to manual radio dispatch</div>
        </div>
      </div>
      <div class="col-4">
        <div class="panel-dark">
          <div class="metric-label">Simulated Bottleneck Risk</div>
          <div style="font-size:28px;font-weight:600;color:var(--status-ok)">LOW (0.12)</div>
          <div style="font-size:11.5px;color:var(--text-dark-sec)">All corridors flowing steadily</div>
        </div>
      </div>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>What-If Predictive Simulation Sandbox</span></h3>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:14px">
        <div style="background:var(--surface-subtle);border:1px solid var(--fjord-line);padding:14px;border-radius:var(--radius-md)">
          <b>Scenario 1: Vessel Surge (+3 Ships)</b>
          <p style="font-size:12px;color:var(--text-dark-sec);margin:6px 0 12px 0">Simulate arrival of 3 high-priority panamax vessels.</p>
          <button class="btn btn-secondary sm" data-a="runScenario" data-i="surge">Run Simulation</button>
        </div>
        <div style="background:var(--surface-subtle);border:1px solid var(--fjord-line);padding:14px;border-radius:var(--radius-md)">
          <b>Scenario 2: Crane QC-01 Breakdown</b>
          <p style="font-size:12px;color:var(--text-dark-sec);margin:6px 0 12px 0">Simulate sudden quayside crane motor failure at Berth B1.</p>
          <button class="btn btn-secondary sm" data-a="runScenario" data-i="crane_fault">Run Simulation</button>
        </div>
        <div style="background:var(--surface-subtle);border:1px solid var(--fjord-line);padding:14px;border-radius:var(--radius-md)">
          <b>Scenario 3: Highway Road Congestion</b>
          <p style="font-size:12px;color:var(--text-dark-sec);margin:6px 0 12px 0">Simulate Pune expressway delay and rail diversion.</p>
          <button class="btn btn-secondary sm" data-a="runScenario" data-i="route_block">Run Simulation</button>
        </div>
      </div>
      <div id="ai-scenario-out" style="margin-top:14px;padding:12px;background:var(--surface-subtle);border:1px solid var(--fjord-line);border-radius:var(--radius-md);font-size:12.5px;color:var(--text-dark-sec)">
        Select a scenario above to run a live turnaround simulation.
      </div>
    </div>
  </div>`;
};

// 12. ===== SUPER ADMIN DASHBOARD =====
V.superAdmin = function () {
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:var(--text-primary);display:flex;align-items:center;gap:8px">${iconSvg("settings", 20)} <span>Super Administrator / Technical Architecture</span></h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Node.js 24 V8 runtime, SQLite native engine, real-time SSE event hub, database maintenance</p>
      </div>
      <button class="btn btn-secondary sm" data-a="resetDemoConfirm">
        <span>Restore Clean Database Seed</span>
      </button>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Database Engine</div>
          <div style="font-size:20px;font-weight:600;color:var(--status-ok)">SQLite 3 (WAL)</div>
          <div style="font-size:11px;color:var(--text-dark-sec)">Concurrent journal mode</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Real-Time Hub</div>
          <div style="font-size:20px;font-weight:600;color:var(--live-cyan)">SSE + Broadcast</div>
          <div style="font-size:11px;color:var(--status-ok)">15s heartbeat active</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">API Latency</div>
          <div style="font-size:20px;font-weight:600;color:var(--status-ok)">&lt; 2 ms</div>
          <div style="font-size:11px;color:var(--text-dark-sec)">Local port 3001</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">RBAC Security</div>
          <div style="font-size:20px;font-weight:600;color:var(--status-ok)">12 Roles Enforced</div>
          <div style="font-size:11px;color:var(--status-ok)">Backend authorization active</div>
        </div>
      </div>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Live Database Tables Overview</span></h3>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px">
        <span class="badge-tag ok">ships (${(D.ships || []).length})</span>
        <span class="badge-tag ok">containers (${(D.conts || []).length})</span>
        <span class="badge-tag ok">berths (${(D.berths || []).length})</span>
        <span class="badge-tag ok">cranes (${(D.cranes || []).length})</span>
        <span class="badge-tag ok">vehicles (${(D.vehicles || []).length})</span>
        <span class="badge-tag ok">drivers (${(D.drivers || []).length})</span>
        <span class="badge-tag ok">warehouses (${(D.wh || []).length})</span>
        <span class="badge-tag ok">dispatches (${(D.disp || []).length})</span>
        <span class="badge-tag ok">users (${(D.users || []).length})</span>
        <span class="badge-tag ok">roles (${(D.roles || []).length})</span>
        <span class="badge-tag ok">audit_logs (${(D.auditLogs || []).length})</span>
      </div>
    </div>
  </div>`;
};
