/* ===== Data layer connected to PortSync API (v2) ===== */
var STG = ["Waiting queue", "Allocated to dock", "Quay loading slot", "In transit", "Delivered"];
var LOC = ["On ship", "Yard", "Quay", "In transit", "Delivered"];
var DEST = ["Rail to Delhi ICD", "Rail to Ahmedabad", "Road to Pune", "Road to Nashik"];

var STAGES = [
  { id: "home", label: "Overview", step: "", alias: ["landing"] },
  { id: "admin", label: "Admin Dashboard", step: "Control", alias: ["control", "dashboard", "master"] },
  { id: "arrivals", label: "Arrivals & Berths", step: "01", alias: ["ships"] },
  { id: "allocation", label: "Allocation Desk", step: "02" },
  { id: "equipment", label: "Equipment", step: "03", alias: ["fleet"] },
  { id: "driver", label: "Driver Console", step: "04", alias: ["drivers", "incab"] },
  { id: "yard", label: "Yard & Cargo", step: "05", alias: ["containers"] },
  { id: "dispatch", label: "Dispatch", step: "06", alias: ["warehouse"] },
  { id: "pulse", label: "Operations Pulse", step: "Pulse" },
  { id: "twin", label: "Digital Twin 3D", step: "3D" },
  { id: "insights", label: "Insights", step: "KPI", alias: ["analytics"] }
];

window.AUTH_TOKEN = localStorage.getItem('portsync_token') || null;
window.CURRENT_ROLE = localStorage.getItem('portsync_role') || 'admin';
window.AUTH_USER = null;

var D = {
  ships: [],
  conts: [],
  containers: [],
  berths: [],
  cranes: [],
  trucks: [],
  vehicles: [],
  drivers: [],
  wh: [],
  warehouses: [],
  disp: [],
  dispatches: [],
  alerts: [],
  maint: [],
  maintenance: [],
  driverTrips: [],
  craneTasks: [],
  roles: [],
  auditLogs: [],
  users: [],
  kpis: null,
  actions: [],
  impact: null,
  forecast: null,
  telemetry: null
};

var ST = {
  health: 70,
  turn: 6.2,
  trend: [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1]
};

var SC = { cd: 0, xs: 0 };
var SEL = null;
var REC = null;
var ACTIVE_TAB = "vehicles";
var EXPANDED_GROUPS = {};
var QUICK_ALLOC_TARGET = null;
var IS_DRAGGING = false;
var IS_TYPING = false;
var PENDING_DIFF = false;
var SELECTED_CARDS = new Set();
var CMD_PALETTE_OPEN = false;
var CMD_SELECTED_IDX = 0;
var CMD_RESULTS = [];
var TOUR_STEP = 0;
var AUTOPILOT = { isRunning: false, stepIndex: 0, speed: 1 };

var chat = [["b", "Hi, I am the PortSync operator assistant. Ask about berths, cranes, ships, containers or active alerts."]];

async function refresh() {
  try {
    var state = await API.get('/api/state');
    D = Object.assign({}, D, state);

    if (state.currentUser) {
      window.AUTH_USER = state.currentUser;
      if (!window.CURRENT_ROLE) {
        window.CURRENT_ROLE = state.currentUser.role;
      }
    }

    if (state.kpis) {
      ST.health = state.kpis.portHealthScore;
      ST.turn = state.kpis.avgTurnaround;
      ST.trend = state.kpis.trend || [];
    }

    // Parallel fetch impact, forecast, and autopilot status
    try {
      var [imp, fcast, ap] = await Promise.all([
        API.get('/api/impact').catch(function() { return null; }),
        API.get('/api/forecast').catch(function() { return null; }),
        API.get('/api/demo/status').catch(function() { return null; })
      ]);
      if (imp) D.impact = imp;
      if (fcast) D.forecast = fcast;
      if (ap) {
        AUTOPILOT = ap;
        updateAutopilotIndicator();
      }
    } catch(e) {}

    // Update global top bar elements
    updateTopBar();

    // Refresh recommendations if vessel selected on allocation desk
    if (SEL && waiting().some(function(s) { return (s.n || s.name) === SEL; })) {
      try {
        REC = await API.get('/api/allocation/recommend?ship=' + encodeURIComponent(SEL));
      } catch (e) {
        REC = null;
      }
    } else {
      REC = null;
    }
  } catch (err) {
    console.error('Refresh error:', err);
    toast(err.message || 'Error loading live state');
  }
}

function updateTopBar() {
  // Update Health Pill
  var hlVal = document.getElementById('hl-val');
  var hlBand = document.getElementById('hl-band');
  if (hlVal && hlBand) {
    var score = ST.health || 70;
    var info = healthBand(score);
    hlVal.textContent = score;
    hlVal.className = 'health-val ' + info.cls;
    hlBand.textContent = info.band;
  }

  // Update Alert Badge
  var badge = document.getElementById('alerts-badge');
  if (badge) {
    var alertCount = (D.alerts || []).length;
    badge.textContent = alertCount;
    badge.style.display = alertCount > 0 ? 'inline-block' : 'none';
  }
}

function updateAutopilotIndicator() {
  var dot = document.getElementById('ap-dot');
  var label = document.getElementById('ap-label');
  var modalStatus = document.getElementById('ap-modal-status');
  var modalStep = document.getElementById('ap-modal-step');

  if (dot && label) {
    if (AUTOPILOT.isRunning) {
      dot.style.display = 'inline-block';
      label.textContent = 'Autopilot (Step ' + AUTOPILOT.stepIndex + '/8)';
    } else {
      dot.style.display = 'none';
      label.textContent = 'Autopilot';
    }
  }

  if (modalStatus && modalStep) {
    modalStatus.textContent = AUTOPILOT.isRunning ? 'Active (Speed x' + AUTOPILOT.speed + ')' : 'Idle';
    modalStatus.style.color = AUTOPILOT.isRunning ? 'var(--status-ok)' : 'var(--live-cyan)';
    modalStep.textContent = 'Step ' + AUTOPILOT.stepIndex + ' / 8';
  }
}

var $ = function(s) { return document.querySelector(s); };
var val = function(i) { var e = $("#" + i); return e ? e.value.trim() : ""; };
var pill = function(t, c) { return '<span class="badge-tag ' + (c || "") + '">' + (t || "") + "</span>"; };
var cls = function(s) {
  return /Active|Docked|Available|Moving|Delivered|Scheduled|Good|on_track/.test(s) ? "ok" :
         /Maint|Delayed|Off|At risk|overrun|bd/.test(s) ? "bd" :
         /Idle|Approach|Waiting|Loading|On trip|Occupied|Vacant|Watch|closing|wa/.test(s) ? "wa" : "";
};
var lv = function(v) { return v < 35 ? "bd" : v < 65 ? "wa" : ""; };
var prc = function(p) { return p === "High" ? "bd" : p === "Medium" ? "wa" : ""; };
var ship = function(n) { return (D.ships || []).find(function(s) { return s.n === n || s.name === n; }); };
var nbox = function(n) { return (D.conts || []).filter(function(c) { return c.ship === n || c.ship_id === n; }).length; };

function waiting() {
  return (D.ships || []).filter(function(s) {
    return s.st === "Approaching" || s.st === "Waiting approval" || s.status === "Approaching" || s.status === "Waiting approval";
  });
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatDwell(sec) {
  sec = Math.max(0, parseInt(sec, 10) || 0);
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return m + "m " + (s < 10 ? "0" : "") + s + "s";
}

function healthBand(score) {
  if (score >= 85) return { band: 'Good', cls: 'ok' };
  if (score >= 70) return { band: 'Watch', cls: 'wa' };
  return { band: 'At risk', cls: 'bd' };
}

function chatDraw() {
  var ch = $("#ch");
  if (!ch) return;
  ch.innerHTML = chat.map(function(m) {
    var isUser = m[0] === "u";
    return `<div style="display:flex;justify-content:${isUser ? 'flex-end' : 'flex-start'}">
      <div style="background:${isUser ? 'var(--fjord-blue-raised)' : 'var(--fjord-blue)'};border:1px solid ${isUser ? 'var(--live-cyan)' : 'var(--fjord-line)'};color:#fff;border-radius:var(--radius-md);padding:8px 12px;font-size:13px;max-width:85%;line-height:1.4">
        ${esc(m[1])}
      </div>
    </div>`;
  }).join("");
  ch.scrollTop = 1e5;
}

var lastToastAction = null;
function toast(t, undoFn) {
  var e = $("#toast");
  var txt = $("#toast-text");
  var undoBtn = $("#toast-undo-btn");
  if (!e || !txt) return;

  txt.textContent = t;
  if (undoFn && undoBtn) {
    undoBtn.style.display = "inline-flex";
    lastToastAction = undoFn;
    undoBtn.onclick = function() {
      if (lastToastAction) {
        lastToastAction();
        lastToastAction = null;
      }
      e.style.display = "none";
    };
  } else if (undoBtn) {
    undoBtn.style.display = "none";
  }

  e.style.display = "flex";
  clearTimeout(toast.t);
  toast.t = setTimeout(function() {
    e.style.display = "none";
    lastToastAction = null;
  }, 4000);
}

function opt(a, sel) {
  return a.map(function(x) {
    var v = x[0], l = x[1] || x[0];
    return '<option value="' + esc(v) + '"' + (v == sel ? " selected" : "") + ">" + esc(l) + "</option>";
  }).join("");
}
