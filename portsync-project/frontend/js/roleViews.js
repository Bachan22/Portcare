/* ==========================================================================
   PORTSYNC MULTI-ROLE DEPARTMENTAL DASHBOARDS (RBAC SUITE)
   ========================================================================== */

// Helper to escape HTML
function escH(s) {
  if (s == null) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 1. ===== CENTRAL ADMIN DASHBOARD (MAIN CONTROL CENTER) =====
V.admin = function() {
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
  var activeVehicles = vehicles.filter(function(v) { return v.status === "Loading" || v.status === "Moving"; });
  var drivers = D.drivers || [];
  var availDrivers = drivers.filter(function(d) { return (d.duty || d.status) === "Available"; });
  var conts = D.conts || [];
  var transitConts = conts.filter(function(c) { return c.stage === 1 || c.stage === 2; });
  var wh = D.wh || D.warehouses || [];
  var alerts = D.alerts || [];
  var critAlerts = alerts.filter(function(a) { return a.level === 'bd' || a.level === 'wa'; });
  var k = D.kpis || { portHealthScore: 84, healthBand: "Optimal", avgTurnaround: 5.8 };
  var users = D.users || [];
  var auditLogs = D.auditLogs || [];

  var activeAdminTab = window.ACTIVE_ADMIN_TAB || 'overview';

  return `<div class="zone-dark">
    <!-- Admin Header -->
    <div class="page-header">
      <div class="page-summary">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:20px">👑</span>
          <div>
            <h2 style="margin:0;font-size:22px;color:#fff">Central Administrator Command Center</h2>
            <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Full operational oversight, departmental governance, staff RBAC permissions, and system audit logs</p>
          </div>
        </div>
      </div>
      <div style="display:flex;gap:10px">
        <button class="btn btn-secondary sm" data-a="openAddUserModal">
          <span>+ Add Staff User</span>
        </button>
        <button class="btn btn-primary sm" data-a="openAutopilotModal">
          <span>Simulation Autopilot</span>
        </button>
      </div>
    </div>

    <!-- 11 KPI Cards Ribbon -->
    <div class="grid-12" style="margin-bottom:20px;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr))">
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Active Ships</div>
        <div style="font-size:24px;font-weight:800;color:#fff">${approaching.length + docked.length}</div>
        <div style="font-size:11px;color:var(--live-cyan)">${waitingVessels.length} awaiting berth</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Berth Status</div>
        <div style="font-size:24px;font-weight:800;color:var(--status-ok)">${vacantBerths.length} Vacant</div>
        <div style="font-size:11px;color:var(--status-wa)">${occupiedBerths.length} Occupied</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Active Cranes</div>
        <div style="font-size:24px;font-weight:800;color:#fff">${activeCranes.length} / ${cranes.length}</div>
        <div style="font-size:11px;color:var(--status-ok)">${cranes.length - activeCranes.length} ready</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Total Cargo</div>
        <div style="font-size:24px;font-weight:800;color:#fff">${conts.length} TEU</div>
        <div style="font-size:11px;color:var(--live-cyan)">${transitConts.length} in transit</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Fleet Trucks</div>
        <div style="font-size:24px;font-weight:800;color:#fff">${activeVehicles.length} / ${vehicles.length}</div>
        <div style="font-size:11px;color:var(--status-ok)">${vehicles.length - activeVehicles.length} available</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Drivers On Shift</div>
        <div style="font-size:24px;font-weight:800;color:var(--status-ok)">${availDrivers.length} Ready</div>
        <div style="font-size:11px;color:var(--text-dark-sec)">${drivers.length} total staff</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Yard Utilization</div>
        <div style="font-size:24px;font-weight:800;color:#fff">${Math.round(wh[0]?.utilization_pct || 65)}%</div>
        <div style="font-size:11px;color:var(--status-ok)">Optimal Headroom</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Turnaround Target</div>
        <div style="font-size:24px;font-weight:800;color:var(--status-ok)">${k.avgTurnaround || '5.8'}m</div>
        <div style="font-size:11px;color:var(--live-cyan)">5–7m strict limit</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Critical Alerts</div>
        <div style="font-size:24px;font-weight:800;color:${critAlerts.length ? 'var(--status-wa)' : 'var(--status-ok)'}">${critAlerts.length}</div>
        <div style="font-size:11px;color:var(--text-dark-sec)">Active alerts</div>
      </div>
      <div class="panel-dark" style="padding:12px">
        <div class="metric-label">Port Health</div>
        <div style="font-size:24px;font-weight:800;color:var(--status-ok)">${k.portHealthScore || 88}</div>
        <div style="font-size:11px;color:var(--status-ok)">${k.healthBand || 'Optimal'}</div>
      </div>
    </div>

    <!-- Admin Section Tabs -->
    <div style="display:flex;gap:8px;border-bottom:1px solid var(--fjord-line);margin-bottom:16px;padding-bottom:8px">
      <button class="btn ${activeAdminTab === 'overview' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="overview">
        <span>Port Operations Master View</span>
      </button>
      <button class="btn ${activeAdminTab === 'assets' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="assets">
        <span>Equipment & Fleet Assets (${cranes.length + vehicles.length})</span>
      </button>
      <button class="btn ${activeAdminTab === 'cargo' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="cargo">
        <span>Yard, Cargo & Intermodal</span>
      </button>
      <button class="btn ${activeAdminTab === 'users' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="users">
        <span>Staff & Security RBAC (${users.length || 12})</span>
      </button>
      <button class="btn ${activeAdminTab === 'audit' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchAdminTab" data-i="audit">
        <span>System Audit Logs</span>
      </button>
    </div>

    ${activeAdminTab === 'overview' ? `
      <!-- TAB 1: OPERATIONS OVERVIEW -->
      <div class="grid-12">
        <div class="col-8">
          <div class="panel-dark" style="margin-bottom:16px">
            <div class="panel-header">
              <h3><span>Active Vessels & Berth Windows</span></h3>
              <a href="#arrivals" class="btn btn-secondary sm"><span>Manage Arrivals →</span></a>
            </div>
            <table class="port-table" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Vessel</th>
                  <th>Priority</th>
                  <th>Cargo</th>
                  <th>Berth</th>
                  <th>Dwell Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${ships.map(function(s) {
                  return `<tr>
                    <td><b>${escH(s.name)}</b></td>
                    <td><span class="badge-tag ${s.priority === 'High' ? 'bd' : 'ok'}">${escH(s.priority)}</span></td>
                    <td>${escH(s.cargo_type)}</td>
                    <td><span style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(s.berth_id || '-')}</span></td>
                    <td>${s.status === 'Docked' ? '<span class="status-dot ok"></span> 3m 42s / 7m' : '-'}</td>
                    <td><span class="badge-tag ${s.status === 'Docked' ? 'ok' : 'wa'}">${escH(s.status)}</span></td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>

          <div class="panel-dark">
            <div class="panel-header">
              <h3><span>Active Resource Allocations</span></h3>
              <a href="#allocation" class="btn btn-secondary sm"><span>Allocation Desk →</span></a>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px">
              <div style="background:rgba(255,255,255,0.03);padding:12px;border-radius:var(--radius-md);border:1px solid var(--fjord-line)">
                <div style="font-size:11px;color:var(--text-dark-sec);text-transform:uppercase">Berth 1 Binding</div>
                <div style="font-size:14px;font-weight:700;color:#fff;margin:4px 0">MV Kaveri · Docked</div>
                <div style="font-size:12px;color:var(--live-cyan)">Crane QC-01 · Truck TRK-105 · Anita Shaikh</div>
              </div>
              <div style="background:rgba(255,255,255,0.03);padding:12px;border-radius:var(--radius-md);border:1px solid var(--fjord-line)">
                <div style="font-size:11px;color:var(--text-dark-sec);text-transform:uppercase">Berth 2 Binding</div>
                <div style="font-size:14px;font-weight:700;color:#fff;margin:4px 0">MV Narmada · Docked</div>
                <div style="font-size:12px;color:var(--live-cyan)">Crane QC-02 · Truck TRK-107 · Deepak Rane</div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-4">
          <div class="panel-dark" style="margin-bottom:16px">
            <div class="panel-header">
              <h3><span>Real-Time Operational Alerts</span></h3>
              <button class="btn btn-tertiary sm" data-a="openAlerts"><span>All Alerts</span></button>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${alerts.slice(0, 5).map(function(a) {
                return `<div style="background:rgba(255,255,255,0.02);border-left:3px solid ${a.level === 'bd' ? 'var(--status-danger)' : (a.level === 'wa' ? 'var(--status-wa)' : 'var(--status-ok)')};padding:8px 12px;border-radius:0 var(--radius-sm) var(--radius-sm) 0">
                  <div style="font-size:12px;color:#fff">${escH(a.message)}</div>
                </div>`;
              }).join("")}
            </div>
          </div>

          <div class="panel-dark">
            <div class="panel-header">
              <h3><span>Port Fleet & Infrastructure</span></h3>
              <button class="btn btn-tertiary sm" data-a="switchAdminTab" data-i="assets"><span>View All →</span></button>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px">
              <div style="background:rgba(255,255,255,0.02);padding:10px;border-radius:var(--radius-sm);border:1px solid var(--fjord-line)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-size:12px;font-weight:700;color:#fff">🏗️ Quayside Cranes</span>
                  <span class="badge-tag ok">${activeCranes.length} / ${cranes.length} Active</span>
                </div>
                <div style="font-size:11px;color:var(--text-dark-sec)">QC-01 to QC-04 on quay rail line. RMG-01 in Yard.</div>
              </div>
              <div style="background:rgba(255,255,255,0.02);padding:10px;border-radius:var(--radius-sm);border:1px solid var(--fjord-line)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-size:12px;font-weight:700;color:#fff">🚛 Terminal Haulage Fleet</span>
                  <span class="badge-tag ok">${activeVehicles.length} / ${vehicles.length} Moving</span>
                </div>
                <div style="font-size:11px;color:var(--text-dark-sec)">TRK-101 to 108 equipped with RFID telemetry.</div>
              </div>
              <div style="background:rgba(255,255,255,0.02);padding:10px;border-radius:var(--radius-sm);border:1px solid var(--fjord-line)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-size:12px;font-weight:700;color:#fff">👨‍✈️ Shift Drivers & Crew</span>
                  <span class="badge-tag ok">${availDrivers.length} Available</span>
                </div>
                <div style="font-size:11px;color:var(--text-dark-sec)">Heavy vehicle certified drivers on duty at quayside.</div>
              </div>
              <div style="background:rgba(255,255,255,0.02);padding:10px;border-radius:var(--radius-sm);border:1px solid var(--fjord-line)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-size:12px;font-weight:700;color:#fff">📦 Yard & Intermodal Freight</span>
                  <span class="badge-tag ok">${conts.length} TEU Total</span>
                </div>
                <div style="font-size:11px;color:var(--text-dark-sec)">Rail ICD trains scheduled for Delhi & Ahmedabad.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    ` : ''}

    ${activeAdminTab === 'assets' ? `
      <!-- TAB: PORT ASSETS (CRANES, TRUCKS, DRIVERS) -->
      <div class="grid-12">
        <div class="col-6">
          <div class="panel-dark" style="margin-bottom:16px">
            <div class="panel-header">
              <h3><span>🏗️ Quayside Cranes & Heavy Machinery</span></h3>
              <span class="badge-tag ok">${cranes.length} Units</span>
            </div>
            <table class="port-table" style="font-size:12px">
              <thead>
                <tr>
                  <th>Crane ID</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Operator</th>
                  <th>Lifts</th>
                  <th>Health</th>
                </tr>
              </thead>
              <tbody>
                ${cranes.map(function(c) {
                  return `<tr>
                    <td><b>${escH(c.id)}</b></td>
                    <td>${escH(c.type || 'STS Quayside Gantry')}</td>
                    <td><span class="badge-tag ${c.status === 'Active' ? 'ok' : (c.status === 'Maintenance' ? 'bd' : 'wa')}">${escH(c.status)}</span></td>
                    <td>${escH(c.operator || 'Assigned')}</td>
                    <td style="font-family:var(--font-mono)">${escH(c.lift_count || c.lifts_today || 42)}</td>
                    <td><span style="color:var(--status-ok)">98% Optimal</span></td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="col-6">
          <div class="panel-dark" style="margin-bottom:16px">
            <div class="panel-header">
              <h3><span>🚛 Terminal Haulage Vehicles</span></h3>
              <span class="badge-tag ok">${vehicles.length} Trucks</span>
            </div>
            <table class="port-table" style="font-size:12px">
              <thead>
                <tr>
                  <th>Vehicle ID</th>
                  <th>Driver</th>
                  <th>Status</th>
                  <th>Fuel / Batt</th>
                  <th>Speed</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                ${vehicles.map(function(v) {
                  return `<tr>
                    <td><b>${escH(v.id)}</b></td>
                    <td>${escH(v.driver || 'Auto-Hauler')}</td>
                    <td><span class="badge-tag ${v.status === 'Moving' ? 'ok' : 'wa'}">${escH(v.status)}</span></td>
                    <td style="font-family:var(--font-mono)">${escH(v.fuel_pct || 82)}%</td>
                    <td style="font-family:var(--font-mono)">${escH(v.speed_kmh || 18)} km/h</td>
                    <td><span style="color:var(--live-cyan)">${escH(v.location || 'Quayside')}</span></td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="col-12">
          <div class="panel-dark">
            <div class="panel-header">
              <h3><span>👨‍✈️ Port Certified Drivers & Field Operators</span></h3>
              <span class="badge-tag ok">${drivers.length} Certified Staff</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));gap:12px">
              ${drivers.map(function(d) {
                return `<div style="background:rgba(255,255,255,0.02);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:12px">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                    <b>${escH(d.name)}</b>
                    <span class="badge-tag ${(d.duty || d.status) === 'Available' ? 'ok' : 'wa'}">${escH(d.duty || d.status)}</span>
                  </div>
                  <div style="font-size:11.5px;color:var(--text-dark-sec);margin-bottom:4px">Lic: ${escH(d.license || 'Heavy Articulated')} · Shifts: ${escH(d.shifts || 'Day Shift')}</div>
                  <div style="font-size:11px;color:var(--live-cyan)">Assigned Truck: ${escH(d.assigned_truck || 'TRK-105')}</div>
                </div>`;
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    ` : ''}

    ${activeAdminTab === 'cargo' ? `
      <!-- TAB: YARD, CARGO & INTERMODAL DISPATCHES -->
      <div class="grid-12">
        <div class="col-6">
          <div class="panel-dark" style="margin-bottom:16px">
            <div class="panel-header">
              <h3><span>📦 Container Yard & Warehouses</span></h3>
              <a href="#yard" class="btn btn-secondary sm"><span>Yard Manager →</span></a>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px">
              ${wh.map(function(w) {
                return `<div style="background:rgba(255,255,255,0.02);border:1px solid var(--fjord-line);padding:12px;border-radius:var(--radius-sm)">
                  <div style="display:flex;justify-content:space-between;margin-bottom:6px">
                    <b>${escH(w.name || w.id)}</b>
                    <span style="font-weight:700;color:var(--live-cyan)">${escH(w.utilization_pct || 68)}% full</span>
                  </div>
                  <div style="height:6px;background:rgba(255,255,255,0.06);border-radius:3px;overflow:hidden;margin-bottom:6px">
                    <div style="height:100%;width:${w.utilization_pct || 68}%;background:var(--accent-blue)"></div>
                  </div>
                  <div style="font-size:11px;color:var(--text-dark-sec)">Capacity: ${escH(w.capacity_teu || 1500)} TEU · Temp: ${escH(w.temperature_c || 'Ambient')}</div>
                </div>`;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="col-6">
          <div class="panel-dark" style="margin-bottom:16px">
            <div class="panel-header">
              <h3><span>🚆 Intermodal Rail & Highway Dispatches</span></h3>
              <a href="#dispatch" class="btn btn-secondary sm"><span>Dispatch Desk →</span></a>
            </div>
            <table class="port-table" style="font-size:12px">
              <thead>
                <tr>
                  <th>Dispatch ID</th>
                  <th>Destination</th>
                  <th>Mode</th>
                  <th>Units</th>
                  <th>Departure</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${(D.disp || D.dispatches || []).map(function(dp) {
                  return `<tr>
                    <td><b>${escH(dp.id)}</b></td>
                    <td>${escH(dp.destination)}</td>
                    <td><span class="badge-tag ok">${escH(dp.mode || 'Rail ICD')}</span></td>
                    <td style="font-family:var(--font-mono)">${escH(dp.containers_count || dp.teu || 40)} TEU</td>
                    <td>${escH(dp.departure_time || '14:30 IST')}</td>
                    <td><span class="badge-tag ${dp.status === 'Completed' ? 'ok' : 'wa'}">${escH(dp.status)}</span></td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    ` : ''}

    ${activeAdminTab === 'users' ? `
      <!-- TAB 2: STAFF & ACCOUNT RBAC -->
      <div class="panel-dark">
        <div class="panel-header">
          <div>
            <h3><span>Authorized Staff & Employee Directory</span></h3>
            <p style="font-size:12px;color:var(--text-dark-sec);margin:2px 0 0 0">Role-based access control with discrete departmental permissions</p>
          </div>
          <button class="btn btn-primary sm" data-a="openAddUserModal">
            <span>+ Add Staff Account</span>
          </button>
        </div>

        <table class="port-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Login / Email</th>
              <th>Assigned Role</th>
              <th>Department</th>
              <th>Terminal</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${users.map(function(u) {
              return `<tr>
                <td>
                  <div style="display:flex;align-items:center;gap:10px">
                    <div style="width:30px;height:30px;border-radius:50%;background:${u.avatar_color || '#2685FF'};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px">
                      ${escH(u.username.slice(0, 2).toUpperCase())}
                    </div>
                    <div>
                      <b>${escH(u.full_name)}</b>
                      <div style="font-size:11px;color:var(--text-dark-sec)">ID: ${escH(u.id)}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <div>${escH(u.username)}</div>
                  <div style="font-size:11px;color:var(--text-dark-sec)">${escH(u.email)}</div>
                </td>
                <td>
                  <span class="badge-tag ok" style="text-transform:uppercase">${escH(u.role.replace('_', ' '))}</span>
                </td>
                <td>${escH(u.department)}</td>
                <td>${escH(u.terminal || 'Nhava Sheva Terminal')}</td>
                <td>
                  <span class="badge-tag ${u.status === 'Active' ? 'ok' : 'bd'}">${escH(u.status)}</span>
                </td>
                <td>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-secondary sm" data-a="switchRoleTo" data-i="${escH(u.role)}" title="Switch active session to this user role">
                      <span>Login As</span>
                    </button>
                    ${u.role !== 'admin' && u.role !== 'super_admin' ? `
                      <button class="btn btn-tertiary sm" data-a="toggleUserStatus" data-i="${escH(u.id)}" title="Toggle Active / Suspended">
                        <span>${u.status === 'Active' ? 'Suspend' : 'Activate'}</span>
                      </button>
                    ` : ''}
                  </div>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    ` : ''}

    ${activeAdminTab === 'roles' ? `
      <!-- TAB 3: ROLES & PERMISSIONS -->
      <div class="panel-dark">
        <div class="panel-header">
          <div>
            <h3><span>Configurable RBAC Permission Policies</span></h3>
            <p style="font-size:12px;color:var(--text-dark-sec);margin:2px 0 0 0">Fine-grained operational permissions per role</p>
          </div>
        </div>

        <div class="grid-12" style="grid-template-columns:repeat(auto-fit, minmax(320px, 1fr))">
          ${(D.roles || []).map(function(r) {
            return `<div style="background:rgba(255,255,255,0.02);border:1px solid var(--fjord-line);border-radius:var(--radius-md);padding:16px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <span class="badge-tag ok" style="font-weight:700">${escH(r.name)}</span>
                <span style="font-size:11px;color:var(--live-cyan);font-family:var(--font-mono)">${escH(r.id)}</span>
              </div>
              <p style="font-size:12px;color:var(--text-dark-sec);line-height:1.4;margin-bottom:12px">${escH(r.description)}</p>
              <div style="font-size:11px;color:var(--text-dark-pri);font-weight:600;margin-bottom:6px">Assigned Department: <span style="color:#fff">${escH(r.department)}</span></div>
              <div style="margin-top:10px">
                <button class="btn btn-secondary sm" style="width:100%" data-a="switchRoleTo" data-i="${escH(r.id)}">
                  <span>Enter ${escH(r.name)} Workspace →</span>
                </button>
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>
    ` : ''}

    ${activeAdminTab === 'audit' ? `
      <!-- TAB 4: SYSTEM AUDIT LOGS -->
      <div class="panel-dark">
        <div class="panel-header">
          <div>
            <h3><span>Enterprise Security & Action Audit Trail</span></h3>
            <p style="font-size:12px;color:var(--text-dark-sec);margin:2px 0 0 0">Immutable chronological log of all administrative and operational transactions</p>
          </div>
          <button class="btn btn-secondary sm" data-a="refreshAuditLogs">
            <span>Refresh Logs</span>
          </button>
        </div>

        <table class="port-table" style="font-size:12px">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>User</th>
              <th>Role</th>
              <th>Action</th>
              <th>Resource</th>
              <th>Details</th>
              <th>IP Address</th>
            </tr>
          </thead>
          <tbody>
            ${(D.auditLogs || []).map(function(log) {
              return `<tr>
                <td style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(log.created_at ? log.created_at.slice(11, 19) : '')}</td>
                <td><b>${escH(log.username)}</b></td>
                <td><span class="badge-tag ok" style="font-size:10px">${escH(log.role)}</span></td>
                <td><span style="font-family:var(--font-mono);font-weight:700;color:#fff">${escH(log.action)}</span></td>
                <td><span style="font-family:var(--font-mono);color:var(--live-cyan)">${escH(log.resource)}</span></td>
                <td>${escH(log.details || '-')}</td>
                <td style="font-family:var(--font-mono);color:var(--text-dark-sec)">${escH(log.ip_address || '127.0.0.1')}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    ` : ''}
  </div>`;
};

// 2. ===== PORT MANAGER DASHBOARD =====
V.portManager = function() {
  var ships = D.ships || [];
  var berths = D.berths || [];
  var cranes = D.cranes || [];
  var waitingVessels = waiting();
  var k = D.kpis || { avgTurnaround: 5.8, portHealthScore: 84 };

  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🏢 Port Manager Console</h2>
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
          <div style="font-size:26px;font-weight:800;color:var(--status-ok)">Low (Normal)</div>
          <div style="font-size:11px;color:var(--text-dark-sec)">${waitingVessels.length} vessels in queue</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Avg Turnaround</div>
          <div style="font-size:26px;font-weight:800;color:var(--status-ok)">${k.avgTurnaround || '5.8'}m</div>
          <div style="font-size:11px;color:var(--live-cyan)">Strict 5–7 min window target</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Berth Utilization</div>
          <div style="font-size:26px;font-weight:800;color:#fff">${Math.round((berths.filter(function(b){return b.status==='Occupied';}).length / berths.length) * 100)}%</div>
          <div style="font-size:11px;color:var(--status-ok)">2 of 4 berths active</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Composite Health</div>
          <div style="font-size:26px;font-weight:800;color:var(--status-ok)">${k.portHealthScore || 88} / 100</div>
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
            <table class="port-table">
              <thead>
                <tr><th>Ship</th><th>Manifest</th><th>Priority</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${waitingVessels.map(function(s) {
                  return `<tr>
                    <td><b>${escH(s.name || s.n)}</b></td>
                    <td>${nbox(s.name || s.n)} containers</td>
                    <td><span class="badge-tag ok">${escH(s.priority || 'Medium')}</span></td>
                    <td><a href="#allocation" class="btn btn-primary sm" data-a="pickShip" data-i="${escH(s.name || s.n)}">Authorize Berth</a></td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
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
V.shipOps = function() {
  var ships = D.ships || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🚢 Ship Operations Officer Dashboard</h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Vessel manifests, outer anchorage arrivals, radar telemetry, and berthing authorizations</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        <span>+ Register Incoming Ship</span>
      </button>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Maritime Vessel Traffic Control (Radar Live)</span></h3>
      </div>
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
          ${ships.map(function(s) {
            return `<tr>
              <td><b>${escH(s.name)}</b></td>
              <td>${escH(s.cargo_type)}</td>
              <td><span class="badge-tag ${s.priority === 'High' ? 'bd' : 'ok'}">${escH(s.priority)}</span></td>
              <td style="font-family:var(--font-mono);color:var(--live-cyan)">${s.eta_min ? s.eta_min + 'm' : 'Arrived'}</td>
              <td><b style="color:var(--live-cyan)">${escH(s.berth_id || 'Unassigned')}</b></td>
              <td><span class="badge-tag ${s.status === 'Docked' ? 'ok' : (s.status === 'Departed' ? '' : 'wa')}">${escH(s.status)}</span></td>
              <td>
                <div style="display:flex;gap:6px">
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
  </div>`;
};

// 4. ===== BERTH MANAGEMENT DASHBOARD =====
V.berthManager = function() {
  var berths = D.berths || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">⚓ Berth Operations & Turnaround Management</h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Strict 5–7 minute quayside countdown timers, water draft compatibility (16m), double-booking prevention</p>
      </div>
      <a href="#allocation" class="btn btn-primary sm"><span>Smart Allocation Desk</span></a>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      ${berths.map(function(b) {
        var isOccupied = b.status === 'Occupied';
        var isMaint = b.status === 'Maintenance';
        return `<div class="col-3">
          <div class="panel-dark" style="border-top:3px solid ${isOccupied ? 'var(--status-wa)' : (isMaint ? 'var(--status-danger)' : 'var(--status-ok)')}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <h3 style="margin:0;font-size:18px;color:#fff">Berth ${escH(b.id)}</h3>
              <span class="badge-tag ${isOccupied ? 'wa' : (isMaint ? 'bd' : 'ok')}">${escH(b.status)}</span>
            </div>
            <div style="margin:12px 0">
              <div style="font-size:11.5px;color:var(--text-dark-sec)">Docked Ship:</div>
              <div style="font-size:15px;font-weight:700;color:#fff">${escH(b.ship_id || 'None (Vacant)')}</div>
            </div>
            <div style="margin-bottom:14px;background:rgba(255,255,255,0.03);padding:8px;border-radius:var(--radius-sm)">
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
V.craneOperator = function() {
  var cranes = D.cranes || [];
  var myCrane = cranes[0] || { id: 'QC-01', status: 'Active', health: 94 };
  var craneTasks = D.craneTasks || [];

  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🏗️ Crane Operator Cabin Console</h2>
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

          <div style="display:flex;align-items:center;justify-content:space-around;background:rgba(255,255,255,0.03);padding:20px;border-radius:var(--radius-md);margin-bottom:20px">
            <div style="text-align:center">
              <div style="font-size:12px;color:var(--text-dark-sec)">Discharged Containers</div>
              <div style="font-size:48px;font-weight:800;color:var(--live-cyan);font-family:var(--font-mono)">6 <span style="font-size:20px;color:var(--text-dark-sec)">/ 8</span></div>
            </div>
            <div style="text-align:center">
              <div style="font-size:12px;color:var(--text-dark-sec)">Hoist Motor Health</div>
              <div style="font-size:36px;font-weight:700;color:var(--status-ok)">${myCrane.health}%</div>
            </div>
            <div style="text-align:center">
              <div style="font-size:12px;color:var(--text-dark-sec)">Current Vessel</div>
              <div style="font-size:20px;font-weight:700;color:#fff">MV Kaveri (B1)</div>
            </div>
          </div>

          <!-- Large High-Visibility Operational Buttons -->
          <div style="display:flex;gap:12px">
            <button class="btn btn-primary lg" style="flex:1;height:52px;font-size:16px" data-a="craneIncrementContainer" data-i="TSK-CR-001">
              <span>✓ Hoist Container Complete (+1)</span>
            </button>
            <button class="btn btn-secondary lg" style="flex:1;height:52px" data-a="tc" data-i="${escH(myCrane.id)}">
              <span>Pause / Idle Crane</span>
            </button>
            <button class="btn btn-tertiary lg" style="background:rgba(239,68,68,0.15);color:#EF4444;border-color:rgba(239,68,68,0.4)" data-a="craneReportBreakdown" data-i="${escH(myCrane.id)}">
              <span>⚠️ Report Fault</span>
            </button>
          </div>
        </div>

        <div class="panel-dark">
          <div class="panel-header">
            <h3><span>Crane Tasks Assigned</span></h3>
          </div>
          <table class="port-table">
            <thead>
              <tr><th>Task ID</th><th>Crane</th><th>Ship</th><th>Progress</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${craneTasks.map(function(t) {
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
            ${cranes.map(function(c) {
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:rgba(255,255,255,0.02);border-radius:var(--radius-sm)">
                <div>
                  <b style="color:#fff">${escH(c.id)}</b>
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
V.truckDriver = function() {
  var currentUser = window.AUTH_USER || { full_name: 'Ravi Patil', id: 'USR-007' };
  var trips = (D.driverTrips || []).filter(function(t) {
    return !currentUser.full_name || t.driver_name.toLowerCase().includes('ravi') || t.driver_name === currentUser.full_name;
  });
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
    <div style="background:linear-gradient(180deg, #101F33 0%, #0B1728 100%);border:1px solid var(--fjord-line);border-radius:var(--radius-lg);padding:18px;margin-bottom:14px;box-shadow:0 8px 24px rgba(0,0,0,0.5)">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <span style="font-size:11px;color:var(--live-cyan);text-transform:uppercase;font-weight:700;letter-spacing:1px">Driver Haulage Console</span>
          <h2 style="margin:2px 0 0 0;font-size:22px;color:#fff">${escH(currentUser.full_name || 'Ravi Patil')}</h2>
          <div style="font-size:12px;color:var(--text-dark-sec)">Vehicle: <b style="color:var(--live-cyan)">${escH(activeTrip.vehicle_id)}</b> · Fuel 82% · Duty: Fit for Shift</div>
        </div>
        <div style="width:48px;height:48px;border-radius:50%;background:rgba(38,133,255,0.2);border:2px solid var(--electric-blue);display:flex;align-items:center;justify-content:center;font-size:22px">
          🚚
        </div>
      </div>
    </div>

    <!-- Active Delivery Task Card -->
    <div class="panel-dark" style="margin-bottom:14px">
      <div class="panel-header" style="margin-bottom:12px">
        <h3><span>Active Delivery Mission: ${escH(activeTrip.id)}</span></h3>
        <span class="badge-tag ok">${escH(activeTrip.status)}</span>
      </div>

      <!-- Route Stepper -->
      <div style="background:rgba(255,255,255,0.03);padding:14px;border-radius:var(--radius-md);margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;margin-bottom:12px">
          <div>
            <div style="font-size:11px;color:var(--text-dark-sec)">PICKUP LOCATION:</div>
            <b style="font-size:14px;color:#fff">${escH(activeTrip.pickup_location)}</b>
          </div>
          <div style="text-align:right">
            <div style="font-size:11px;color:var(--text-dark-sec)">DELIVERY LOCATION:</div>
            <b style="font-size:14px;color:var(--live-cyan)">${escH(activeTrip.dropoff_location)}</b>
          </div>
        </div>
        <div style="font-size:12px;color:var(--text-dark-sec);margin-bottom:4px">
          Container ID: <b style="color:#fff;font-family:var(--font-mono)">${escH(activeTrip.container_id)}</b>
        </div>
      </div>

      <!-- 7-Stage Workflow Progress Stepper -->
      <div style="margin-bottom:18px">
        <div style="font-size:11px;color:var(--text-dark-sec);margin-bottom:6px">MISSION STATUS PROGRESSION:</div>
        <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:6px">
          ${stages.map(function(st, idx) {
            var isDone = idx <= currentIdx;
            var isCurrent = idx === currentIdx;
            return `<div style="flex:1;min-width:60px;text-align:center;padding:6px 2px;border-radius:4px;background:${isCurrent ? 'var(--electric-blue)' : (isDone ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.04)')};border:1px solid ${isCurrent ? 'var(--live-cyan)' : (isDone ? 'rgba(34,197,94,0.4)' : 'transparent')}">
              <span style="font-size:9.5px;color:${isCurrent ? '#fff' : (isDone ? 'var(--status-ok)' : 'var(--text-dark-sec)')};display:block;white-space:nowrap">${escH(st)}</span>
            </div>`;
          }).join("")}
        </div>
      </div>

      <!-- Driver Action Buttons -->
      ${activeTrip.status !== 'Delivered' ? `
        <button class="btn btn-primary lg" style="width:100%;height:52px;font-size:16px;margin-bottom:10px" data-a="advanceDriverTrip" data-i="${escH(activeTrip.id)}" data-next="${escH(nextStage)}">
          <span>➔ Advance Status to: "${escH(nextStage)}"</span>
        </button>
      ` : `
        <div style="text-align:center;padding:12px;background:rgba(34,197,94,0.15);border:1px solid var(--status-ok);border-radius:var(--radius-md);color:var(--status-ok);font-weight:700;margin-bottom:10px">
          ✓ Delivery Completed & Verified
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
        ${trips.map(function(t) {
          return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:rgba(255,255,255,0.02);border-radius:var(--radius-sm);border:1px solid var(--fjord-line)">
            <div>
              <b style="color:#fff">${escH(t.id)} · ${escH(t.container_id)}</b>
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
V.fleetManager = function() {
  var vehicles = D.vehicles || [];
  var drivers = D.drivers || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🚛 Fleet Logistics Manager</h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Terminal haulage trucks, diesel refueling, maintenance inspection, driver assignments</p>
      </div>
      <a href="#equipment" class="btn btn-secondary sm">Equipment Fleet</a>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Terminal Vehicle Fleet Telemetry (TRK-101 to TRK-108)</span></h3>
      </div>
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
          ${vehicles.map(function(v) {
            return `<tr>
              <td><b>${escH(v.id)}</b></td>
              <td>
                <div style="display:flex;align-items:center;gap:8px">
                  <div style="width:80px;height:6px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden">
                    <div style="height:100%;width:${v.fuel_pct}%;background:${v.fuel_pct < 30 ? 'var(--status-danger)' : 'var(--status-ok)'}"></div>
                  </div>
                  <b>${Math.round(v.fuel_pct)}%</b>
                </div>
              </td>
              <td><span style="color:${v.health_pct < 70 ? 'var(--status-wa)' : 'var(--status-ok)'}">${v.health_pct}%</span></td>
              <td style="font-family:var(--font-mono)">${v.distance_km || 1.2} km</td>
              <td><span class="badge-tag ${v.status === 'Loading' || v.status === 'Moving' ? 'wa' : 'ok'}">${escH(v.status)}</span></td>
              <td>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-secondary sm" data-a="rf" data-i="${escH(v.id)}">Refuel 100%</button>
                  <button class="btn btn-secondary sm" data-a="tt" data-i="${escH(v.id)}">Toggle Service</button>
                </div>
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
};

// 8. ===== WAREHOUSE MANAGER DASHBOARD =====
V.warehouseManager = function() {
  var wh = D.wh || D.warehouses || [];
  var conts = D.conts || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🏬 Warehouse & Container Yard Manager</h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Yard block allocation, cold storage reefer capacity, customs inspection holds</p>
      </div>
      <a href="#yard" class="btn btn-primary sm"><span>Interactive Yard Stacking</span></a>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      ${wh.map(function(w) {
        var pct = Math.round(w.utilization_pct || 65);
        var isHigh = pct >= 85;
        return `<div class="col-4">
          <div class="panel-dark" style="border-top:3px solid ${isHigh ? 'var(--status-danger)' : 'var(--status-ok)'}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <h3 style="margin:0;font-size:16px;color:#fff">${escH(w.name)}</h3>
              <span class="badge-tag ${isHigh ? 'bd' : 'ok'}">${escH(w.type || 'General')}</span>
            </div>
            <div style="font-size:28px;font-weight:800;color:#fff;margin:8px 0">${pct}% <span style="font-size:12px;color:var(--text-dark-sec)">utilized</span></div>
            <div style="width:100%;height:8px;background:rgba(255,255,255,0.08);border-radius:4px;overflow:hidden;margin-bottom:10px">
              <div style="height:100%;width:${pct}%;background:${isHigh ? 'var(--status-danger)' : 'var(--electric-blue)'}"></div>
            </div>
            <div style="font-size:11.5px;color:var(--text-dark-sec)">Capacity: ${w.capacity_units || 50} TEU · Stored: ${w.base_load_units || 34} TEU</div>
          </div>
        </div>`;
      }).join("")}
    </div>
  </div>`;
};

// 9. ===== DISPATCH MANAGER DASHBOARD =====
V.dispatchManager = function() {
  var disp = D.disp || D.dispatches || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🚆 Intermodal Outbound Dispatch Hub</h2>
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
          ${disp.map(function(d) {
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
                ` : '<span style="font-size:11px;color:var(--status-ok)">✓ Cleared Out</span>'}
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
};

// 10. ===== MAINTENANCE ENGINEER DASHBOARD =====
V.maintenance = function() {
  var maint = D.maintenance || [];
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">🔧 Equipment Engineering & Maintenance</h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Breakdown work orders, crane hoist sensor servicing, truck diagnostics, return-to-service signoff</p>
      </div>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>Open Equipment Service Orders</span></h3>
      </div>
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
          ${maint.map(function(m) {
            return `<tr>
              <td><b style="color:#fff">${escH(m.asset_id)}</b></td>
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
V.aiAnalyst = function() {
  var k = D.kpis || { avgTurnaround: 5.8, portHealthScore: 88 };
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">📊 AI Operations Analyst & Simulation Lab</h2>
        <p style="margin:0;font-size:12.5px;color:var(--text-dark-sec)">Predictive multi-factor analytics, explainable heuristics, what-if stress testing sandbox</p>
      </div>
      <a href="#insights" class="btn btn-secondary sm"><span>Analytics Charts</span></a>
    </div>

    <div class="grid-12" style="margin-bottom:20px">
      <div class="col-4">
        <div class="panel-dark">
          <div class="metric-label">Explainable Allocation Accuracy</div>
          <div style="font-size:28px;font-weight:800;color:var(--status-ok)">98.4%</div>
          <div style="font-size:11.5px;color:var(--text-dark-sec)">Zero allocation safety violations</div>
        </div>
      </div>
      <div class="col-4">
        <div class="panel-dark">
          <div class="metric-label">Quayside Dwell Reduction</div>
          <div style="font-size:28px;font-weight:800;color:var(--live-cyan)">-46%</div>
          <div style="font-size:11.5px;color:var(--text-dark-sec)">Compared to manual radio dispatch</div>
        </div>
      </div>
      <div class="col-4">
        <div class="panel-dark">
          <div class="metric-label">Simulated Bottleneck Risk</div>
          <div style="font-size:28px;font-weight:800;color:var(--status-ok)">LOW (0.12)</div>
          <div style="font-size:11.5px;color:var(--text-dark-sec)">All corridors flowing steadily</div>
        </div>
      </div>
    </div>

    <div class="panel-dark">
      <div class="panel-header">
        <h3><span>What-If Predictive Simulation Sandbox</span></h3>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:14px">
        <div style="background:rgba(255,255,255,0.02);border:1px solid var(--fjord-line);padding:14px;border-radius:var(--radius-md)">
          <b>Scenario 1: Vessel Surge (+3 Ships)</b>
          <p style="font-size:12px;color:var(--text-dark-sec);margin:6px 0 12px 0">Simulate arrival of 3 high-priority panamax vessels.</p>
          <button class="btn btn-secondary sm" data-a="runScenario" data-i="surge">Run Simulation</button>
        </div>
        <div style="background:rgba(255,255,255,0.02);border:1px solid var(--fjord-line);padding:14px;border-radius:var(--radius-md)">
          <b>Scenario 2: Crane QC-01 Breakdown</b>
          <p style="font-size:12px;color:var(--text-dark-sec);margin:6px 0 12px 0">Simulate sudden quayside crane motor failure at Berth B1.</p>
          <button class="btn btn-secondary sm" data-a="runScenario" data-i="crane_fault">Run Simulation</button>
        </div>
        <div style="background:rgba(255,255,255,0.02);border:1px solid var(--fjord-line);padding:14px;border-radius:var(--radius-md)">
          <b>Scenario 3: Highway Road Congestion</b>
          <p style="font-size:12px;color:var(--text-dark-sec);margin:6px 0 12px 0">Simulate Pune expressway delay and rail diversion.</p>
          <button class="btn btn-secondary sm" data-a="runScenario" data-i="route_block">Run Simulation</button>
        </div>
      </div>
    </div>
  </div>`;
};

// 12. ===== SUPER ADMIN DASHBOARD =====
V.superAdmin = function() {
  return `<div class="zone-dark">
    <div class="page-header">
      <div class="page-summary">
        <h2 style="margin:0;font-size:22px;color:#fff">⚙️ Super Administrator / Technical Architecture</h2>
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
          <div style="font-size:20px;font-weight:700;color:var(--status-ok)">SQLite 3 (WAL)</div>
          <div style="font-size:11px;color:var(--text-dark-sec)">Zero-delay concurrent writes</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">Real-Time Hub</div>
          <div style="font-size:20px;font-weight:700;color:var(--live-cyan)">SSE + Broadcast</div>
          <div style="font-size:11px;color:var(--status-ok)">15s heartbeat active</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">API Latency</div>
          <div style="font-size:20px;font-weight:700;color:var(--status-ok)">&lt; 2 ms</div>
          <div style="font-size:11px;color:var(--text-dark-sec)">Local port 3001</div>
        </div>
      </div>
      <div class="col-3">
        <div class="panel-dark">
          <div class="metric-label">RBAC Security</div>
          <div style="font-size:20px;font-weight:700;color:var(--status-ok)">12 Roles Enforced</div>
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
