/* ===== Data layer connected to PortSync API ===== */
var STG = ["Waiting queue", "Allocated", "Loading slot", "In transit", "Delivered"];
var LOC = ["On ship", "Yard", "Quay", "In transit", "Delivered"];
var DEST = ["Rail to Delhi ICD", "Rail to Ahmedabad", "Road to Pune", "Road to Nashik"];

var D = {
  ships: [],
  conts: [],
  berths: [],
  cranes: [],
  trucks: [],
  drivers: [],
  wh: [],
  disp: [],
  alerts: [],
  maint: [],
  kpis: null
};

var ST = {
  health: 87,
  turn: 6.2,
  trend: [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1]
};

var SC = { cd: 0, xs: 0 };
var SEL = null;
var REC = null;
var chat = [["b", "Hi, I am the PortSync assistant. Ask about berths, cranes, ships, containers or alerts."]];

async function refresh() {
  try {
    var state = await API.get('/api/state');
    D = state;
    if (state.kpis) {
      ST.health = state.kpis.portHealthScore;
      ST.turn = state.kpis.avgTurnaround;
      ST.trend = state.kpis.trend || [];
    }
    if (SEL && waiting().some(function(s){ return (s.n || s.name) === SEL; })) {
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

var $ = function(s) { return document.querySelector(s); };
var val = function(i) { var e = $("#" + i); return e ? e.value.trim() : ""; };
var pill = function(t, c) { return '<span class="p ' + (c || "") + '">' + t + "</span>"; };
var bar = function(v, c) { return '<div class="bar"><i class="' + (c || "") + '" style="width:' + v + '%"></i></div>'; };
var cls = function(s) {
  return /Active|Docked|Available|Moving|Delivered|Scheduled/.test(s) ? "ok" :
         /Maint|Delayed|Off/.test(s) ? "bd" :
         /Idle|Approach|Waiting|Loading|On trip|Occupied|Vacant/.test(s) ? "wa" : "";
};
var lv = function(v) { return v < 35 ? "bd" : v < 65 ? "wa" : ""; };
var prc = function(p) { return p === "High" ? "bd" : p === "Medium" ? "wa" : ""; };
var ship = function(n) { return D.ships.find(function(s) { return s.n === n || s.name === n; }); };
var nbox = function(n) { return D.conts.filter(function(c) { return c.ship === n || c.ship_id === n; }).length; };

function tbl(h, r) {
  return '<div class="sc"><table><thead><tr>' +
    h.map(function(x) { return "<th>" + x + "</th>"; }).join("") +
    "</tr></thead><tbody>" +
    r.map(function(x) { return "<tr>" + x.map(function(c) { return "<td>" + c + "</td>"; }).join("") + "</tr>"; }).join("") +
    "</tbody></table></div>";
}

function toast(t) {
  var e = $("#toast");
  if (!e) return;
  e.textContent = t;
  e.style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(function() { e.style.display = "none"; }, 2600);
}

function opt(a, sel) {
  return a.map(function(x) {
    var v = x[0], l = x[1] || x[0];
    return '<option value="' + v + '"' + (v == sel ? " selected" : "") + ">" + l + "</option>";
  }).join("");
}

function field(l, h) {
  return '<label class="f"><small>' + l + "</small>" + h + "</label>";
}
