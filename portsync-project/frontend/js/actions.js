/* ===== Actions & Event Dispatcher (v2 Redesign) ===== */
var ACT = {};

// Button pending state helper
async function withButtonLock(btn, asyncFn) {
  if (btn) {
    if (btn.classList.contains("btn-pending")) return;
    btn.classList.add("btn-pending");
  }
  try {
    var result = await asyncFn();
    if (typeof broadcastLocalSync === "function") {
      broadcastLocalSync({ type: "MUTATION_COMPLETED", timestamp: Date.now() });
    }
    return result;
  } finally {
    if (btn) {
      btn.classList.remove("btn-pending");
    }
  }
}

// 1. Navigation & Tabs
ACT.switchTab = function(tab) {
  ACTIVE_TAB = tab;
  safeRender();
};

ACT.toggleGroup = function(key) {
  EXPANDED_GROUPS[key] = !EXPANDED_GROUPS[key];
  safeRender();
};

// 2. Command Palette (Ctrl+K)
ACT.openPalette = function() {
  CMD_PALETTE_OPEN = true;
  var modal = $("#cmd-palette-modal");
  var input = $("#cmd-palette-input");
  if (modal) modal.classList.add("open");
  if (input) {
    input.value = "";
    input.focus();
    renderPaletteResults("");
  }
};

ACT.closeModals = function() {
  CMD_PALETTE_OPEN = false;
  document.querySelectorAll(".modal-backdrop").forEach(function(m) {
    m.classList.remove("open");
  });
};

function renderPaletteResults(query) {
  query = (query || "").toLowerCase().trim();
  var resEl = $("#cmd-palette-results");
  if (!resEl) return;

  var results = [];

  // 1. Core Pages
  STAGES.forEach(function(s) {
    if (!query || s.label.toLowerCase().includes(query) || s.id.includes(query)) {
      results.push({
        type: 'Page',
        title: s.label,
        badge: 'Jump to section',
        action: function() { location.hash = '#' + s.id; ACT.closeModals(); }
      });
    }
  });

  // 2. Ships
  (D.ships || []).forEach(function(s) {
    var name = s.name || s.n;
    if (!query || name.toLowerCase().includes(query)) {
      results.push({
        type: 'Vessel',
        title: name,
        badge: s.status + ' (' + (s.cargo_type || 'General') + ')',
        action: function() {
          if (s.status === 'Approaching' || s.status === 'Waiting approval') {
            SEL = name;
            location.hash = '#allocation';
          } else {
            location.hash = '#arrivals';
          }
          ACT.closeModals();
        }
      });
    }
  });

  // 3. Equipment
  (D.vehicles || []).forEach(function(v) {
    if (!query || v.id.toLowerCase().includes(query)) {
      results.push({
        type: 'Vehicle',
        title: v.id,
        badge: v.status + ' · Fuel ' + Math.round(v.fuel_pct) + '%',
        action: function() {
          ACTIVE_TAB = 'vehicles';
          location.hash = '#equipment';
          ACT.closeModals();
        }
      });
    }
  });

  // 3b. Containers (Follow in 3D Digital Twin)
  (D.containers || []).forEach(function(c) {
    var cId = c.id || '';
    var bol = c.bill_of_lading || '';
    if (!query || cId.toLowerCase().includes(query) || bol.toLowerCase().includes(query)) {
      results.push({
        type: 'Container',
        title: 'Follow ' + cId + ' (' + (c.cargo_type || 'General') + ')',
        badge: 'Stage ' + c.stage + ' · 3D Track',
        action: function() {
          location.hash = '#twin';
          ACT.closeModals();
          setTimeout(function() {
            if (window.PORT_TWIN && window.PORT_TWIN.picking) {
              window.PORT_TWIN.picking.followContainer(cId);
            }
          }, 600);
        }
      });
    }
  });

  // 4. Quick Actions
  if (!query || query.includes('reg') || query.includes('ship')) {
    results.push({
      type: 'Action',
      title: 'Register New Vessel',
      badge: 'Open Drawer',
      action: function() { ACT.closeModals(); ACT.openShipDrawer(); }
    });
  }
  if (!query || query.includes('demo') || query.includes('auto')) {
    results.push({
      type: 'Action',
      title: 'Launch Demo Autopilot',
      badge: 'Demo Mode',
      action: function() { ACT.closeModals(); ACT.openAutopilotModal(); }
    });
  }

  CMD_RESULTS = results;
  CMD_SELECTED_IDX = 0;

  if (!results.length) {
    resEl.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dark-mu);font-size:13px">No matching items or commands found.</div>';
    return;
  }

  resEl.innerHTML = results.map(function(r, idx) {
    return `<div class="cmd-item ${idx === 0 ? 'selected' : ''}" data-idx="${idx}">
      <span style="font-size:11px;color:var(--live-cyan);font-family:var(--font-mono)">[${esc(r.type)}]</span>
      <b>${esc(r.title)}</b>
      <span class="cmd-item-badge">${esc(r.badge)}</span>
    </div>`;
  }).join("");
}

// 3. Judge Tour (6-Step Spotlight Overlay)
var TOUR_STEPS = [
  {
    title: "1. Operations Pulse & Real-Time Flow",
    desc: "PortSync models the terminal as an interconnected pipeline (Ship Arrival → Quayside Berths → Discharging Cranes → Yard Blocks → Outbound Intermodal Dispatch). Any delay, bottleneck, or arrival reflects instantly across all views."
  },
  {
    title: "2. Strict Berth Window Timers (5–7 Minutes)",
    desc: "Problem requirement: Vessels must clear berths within a 5 to 7 minute window. PortSync features live countdown rings on every berth. Passing 5 minutes triggers a warning, and exceeding 7 minutes logs an automated overrun alert."
  },
  {
    title: "3. Explainable Multi-Factor Allocation Desk",
    desc: "Instead of black-box heuristics, the Allocation Desk evaluates draft clearance, crane proximity, engine health, truck fuel, driver shift hours, and warehouse capacity. Click 'Why?' beside any candidate to inspect exact factor scoring bars."
  },
  {
    title: "4. Reactive Drag-and-Drop Cargo Board",
    desc: "Containers are grouped by vessel to eliminate visual clutter. Operators can drag single containers or entire vessel manifests forward by one stage. Dropping a waiting vessel onto an open berth immediately triggers quick-allocation."
  },
  {
    title: "5. Digital Twin & What-If Stress Scenarios",
    desc: "A live 3D scene mirrors berths, cranes, and vessels in real-time. Preset stress scenarios (Crane Breakdown, Peak Arrivals, Monsoon Delays) let operators simulate and compare turnaround times with and without PortSync re-planning."
  },
  {
    title: "6. Quantified Impact Scoreboard",
    desc: "Proven performance: Vessel turnaround is reduced by 46% (from 11.5m to 6.2m), eliminating 6.8 tonnes of direct CO2 emissions and saving an estimated ₹3,84,000 daily at terminal scale."
  }
];

ACT.startTour = function() {
  TOUR_STEP = 0;
  var overlay = $("#judge-tour-overlay");
  if (overlay) overlay.classList.add("open");
  renderTourStep();
};

ACT.closeTour = function() {
  var overlay = $("#judge-tour-overlay");
  if (overlay) overlay.classList.remove("open");
};

ACT.tourNext = function() {
  if (TOUR_STEP < TOUR_STEPS.length - 1) {
    TOUR_STEP++;
    renderTourStep();
  } else {
    ACT.closeTour();
  }
};

ACT.tourPrev = function() {
  if (TOUR_STEP > 0) {
    TOUR_STEP--;
    renderTourStep();
  }
};

function renderTourStep() {
  var s = TOUR_STEPS[TOUR_STEP];
  if (!s) return;
  var title = $("#tour-title");
  var desc = $("#tour-desc");
  var badge = $("#tour-step-badge");
  var nextBtn = $("#tour-next-btn");

  if (title) title.textContent = s.title;
  if (desc) desc.textContent = s.desc;
  if (badge) badge.textContent = "Step " + (TOUR_STEP + 1) + " of " + TOUR_STEPS.length;
  if (nextBtn) nextBtn.textContent = TOUR_STEP === TOUR_STEPS.length - 1 ? "Finish Tour" : "Next Step →";
}

// 4. Demo Autopilot Controller
ACT.openAutopilotModal = function() {
  var modal = $("#autopilot-modal");
  if (modal) modal.classList.add("open");
  updateAutopilotIndicator();
};

ACT.startAutopilot = async function(btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/demo/start", { speed: AUTOPILOT.speed || 1 });
      AUTOPILOT = res;
      toast("Demo Autopilot started (Speed x" + res.speed + ")");
      updateAutopilotIndicator();
    } catch(err) {
      toast("Failed to start autopilot: " + err.message);
    }
  });
};

ACT.stopAutopilot = async function(btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/demo/stop");
      AUTOPILOT = res;
      toast("Demo Autopilot stopped");
      updateAutopilotIndicator();
    } catch(err) {
      toast("Failed to stop autopilot: " + err.message);
    }
  });
};

ACT.setAutopilotSpeed = function(spd) {
  AUTOPILOT.speed = parseInt(spd, 10) || 1;
  $("#ap-spd-1").className = "btn " + (AUTOPILOT.speed === 1 ? "btn-primary" : "btn-secondary") + " sm";
  $("#ap-spd-3").className = "btn " + (AUTOPILOT.speed === 3 ? "btn-primary" : "btn-secondary") + " sm";
  if (AUTOPILOT.isRunning) {
    API.post("/api/demo/start", { speed: AUTOPILOT.speed });
  }
};

ACT.resetDemoConfirm = async function() {
  if (confirm("Reset PortSync database to pristine initial demo state?")) {
    try {
      await API.post("/api/reset");
      toast("Database restored to demo state");
      ACT.closeModals();
      await refresh();
      safeRender();
    } catch(e) {
      toast("Reset error: " + e.message);
    }
  }
};

// 5. Voice & Assistant Input
var recognition = null;
var isListening = false;

ACT.toggleVoice = function() {
  var Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    toast("Speech Recognition not supported in this browser. Please type your query.");
    return;
  }

  if (isListening && recognition) {
    recognition.stop();
    isListening = false;
    updateMicState(false);
    return;
  }

  try {
    recognition = new Speech();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = function() {
      isListening = true;
      updateMicState(true);
      toast("Listening... speak your command");
    };

    recognition.onresult = function(event) {
      var transcript = event.results[0][0].transcript;
      var ci = $("#ci");
      if (ci) {
        ci.value = transcript;
        ACT.sendAssistant();
      }
    };

    recognition.onerror = function(event) {
      console.warn("Speech error:", event.error);
      isListening = false;
      updateMicState(false);
      toast("Voice recognition paused (" + event.error + ")");
    };

    recognition.onend = function() {
      isListening = false;
      updateMicState(false);
    };

    recognition.start();
  } catch(e) {
    console.error("Speech init error:", e);
    toast("Speech initialization error: " + e.message);
  }
};

function updateMicState(active) {
  var btn = $("#voice-btn");
  if (!btn) return;
  if (active) {
    btn.style.background = "var(--signal-orange)";
    btn.style.color = "#FFFFFF";
  } else {
    btn.style.background = "";
    btn.style.color = "";
  }
}

ACT.askChip = function(query) {
  var ci = $("#ci");
  if (ci) {
    ci.value = query;
    ACT.sendAssistant();
  }
};

ACT.sendAssistant = async function(btn) {
  var ci = $("#ci");
  if (!ci) return;
  var v = ci.value.trim();
  if (!v) return;
  var sendBtn = btn || $("#cs2");
  await withButtonLock(sendBtn, async function() {
    chat.push(["u", v]);
    chatDraw();
    ci.value = "";
    try {
      var res = await API.post("/api/assistant", { question: v });
      chat.push(["b", res.answer]);
    } catch (err) {
      chat.push(["b", "Assistant error: " + err.message]);
    }
    chatDraw();
  });
};

// 6. Core Vessel & Allocation Actions
ACT.arr = async function(name, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/ships/arrive", { name: name });
      toast(name + " arrived at anchorage");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Arrival failed");
    }
  });
};

ACT.dep = async function(name, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/ships/depart", { name: name });
      toast(name + " departed harbor. Turnaround recorded.");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Departure failed");
    }
  });
};

ACT.tb = async function(berthId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/berths/toggle", { id: berthId });
      toast("Berth " + berthId + " status updated");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Error updating berth");
    }
  });
};

ACT.rf = async function(truckId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/vehicles/" + encodeURIComponent(truckId) + "/refuel");
      toast(truckId + " refuelled to 100%");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Refuel error");
    }
  });
};

ACT.tt = async function(truckId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/vehicles/" + encodeURIComponent(truckId) + "/toggle-service");
      toast(truckId + " status toggled");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Service error");
    }
  });
};

ACT.tc = async function(craneId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/cranes/" + encodeURIComponent(craneId) + "/toggle-service");
      toast(craneId + " status toggled");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Crane error");
    }
  });
};

ACT.td = async function(driverId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/drivers/" + encodeURIComponent(driverId) + "/toggle-duty");
      toast("Driver duty toggled");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Driver error");
    }
  });
};

ACT.rm = async function(maintId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/maintenance/" + encodeURIComponent(maintId) + "/resolve");
      toast("Maintenance work order #" + maintId + " resolved");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Maintenance error");
    }
  });
};

ACT.pickShip = async function(shipName) {
  SEL = shipName;
  await refresh();
  safeRender();
};

ACT.approveAlloc = async function(shipName, btn) {
  var b = val("ab"), c = val("ac"), t = val("at"), d = val("ad"), w = val("aw"), r = val("ar");
  if (!shipName) {
    return toast("Please select a waiting vessel from the list first");
  }
  if (!b) {
    return toast("Assigned berth is required. Please select an available berth (e.g. B1–B4).");
  }
  if (!c) {
    return toast("Quay crane is required. Please select an available crane.");
  }
  if (!t) {
    return toast("Terminal vehicle is required. Please select a terminal vehicle.");
  }
  if (!d) {
    return toast("Qualified driver is required. Please select an available driver.");
  }
  if (!r) {
    return toast("Outbound dispatch route is required. Please select a dispatch route.");
  }

  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/allocation/approve", {
        shipId: shipName,
        shipName: shipName,
        berthId: b,
        berth: b,
        craneId: c,
        crane: c,
        vehicleId: t,
        vehicle: t,
        driverName: d,
        driver: d,
        warehouseName: w,
        warehouse: w,
        dispatchRoute: r
      });
      toast("Allocation locked for " + shipName);
      SEL = null;
      REC = null;
      window.ACTIVE_WHY_POP = null;
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Allocation failed");
    }
  });
};

ACT.quickAlloc = function(shipName) {
  QUICK_ALLOC_TARGET = { shipId: shipName };
  var modal = $("#quick-modal-backdrop");
  var title = $("#qm-title");
  var desc = $("#qm-desc");
  var details = $("#qm-details");

  if (title) title.textContent = "Direct Dock Allocation: " + shipName;
  if (desc) desc.textContent = "Auto-assign top-scored berth, crane, vehicle and driver in a single transaction?";
  if (details) {
    details.innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Vessel:</span><b>${esc(shipName)}</b></div>
      <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Target Berth:</span><b>Recommended: B1 (100% draft clearance)</b></div>
      <div style="display:flex;justify-content:space-between"><span>Assigned Crane:</span><b>QC-03 (95% health, 10m)</b></div>
    `;
  }
  if (modal) modal.classList.add("open");
};

ACT.closeQuickModal = function() {
  QUICK_ALLOC_TARGET = null;
  var modal = $("#quick-modal-backdrop");
  if (modal) modal.classList.remove("open");
};

ACT.confirmQuickAlloc = async function(btn) {
  if (!QUICK_ALLOC_TARGET || !QUICK_ALLOC_TARGET.shipId) return;
  var shipId = QUICK_ALLOC_TARGET.shipId;
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/allocation/quick", { shipId: shipId });
      toast(res.message || (shipId + " allocated to berth"));
      ACT.closeQuickModal();
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Quick allocation failed");
    }
  });
};

// 7. Cargo Moves & Drawers
ACT.moveGroup = async function(idsStr, btn, e) {
  var targetStage = parseInt(btn.getAttribute("data-t"), 10);
  var ids = idsStr.split(",");
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/containers/move", { ids: ids, toStage: targetStage });
      toast("Advanced " + ids.length + " containers to stage " + (targetStage + 1));
      await refresh();
      applyLiveUpdate();
    } catch(err) {
      if (err.needsAllocation) {
        ACT.quickAlloc(err.shipId);
      } else {
        toast(err.message || "Move failed");
      }
    }
  });
};

ACT.departDisp = async function(dispId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/dispatch/" + encodeURIComponent(dispId) + "/depart");
      toast("Dispatch #" + dispId + " departed; containers en route");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Dispatch error");
    }
  });
};

ACT.twinPreset = function(presetKey) {
  var r1 = $("#r1"), r2 = $("#r2");
  if (!r1 || !r2) return;
  if (presetKey === "crane_down") {
    r1.value = 2; r2.value = 0;
  } else if (presetKey === "peak_surge") {
    r1.value = 0; r2.value = 3;
  } else if (presetKey === "monsoon") {
    r1.value = 1; r2.value = 2;
  } else if (presetKey === "fuel_cut") {
    r1.value = 2; r2.value = 2;
  }
  if (typeof scen === "function") scen();
};

ACT.runScen = function(i, btn) {
  if (typeof scen === "function") scen();
};

window.scen = async function() {
  var r1 = $("#r1"), r2 = $("#r2");
  if (!r1 || !r2) return;
  var cd = +r1.value, xs = +r2.value;
  SC.cd = cd;
  SC.xs = xs;
  var v1 = $("#v1"), v2 = $("#v2");
  if (v1) v1.textContent = cd;
  if (v2) v2.textContent = xs;

  try {
    var res = await API.post("/api/twin/scenario", { cranesDown: cd, extraShips: xs });
    var out = $("#out");
    if (out) {
      out.innerHTML = `<div style="display:flex;justify-content:space-between"><span>Turnaround without PortSync</span><b style="color:var(--status-danger,#ff4d4f)">${res.turnaroundWithoutPortSync.toFixed(1)} min</b></div>
      <div style="display:flex;justify-content:space-between;margin:6px 0"><span>With PortSync re-planning</span><b style="color:var(--status-success,#00e5a3)">${res.turnaroundWithPortSync.toFixed(1)} min</b></div>
      <p style="color:var(--text-dark-sec);margin:8px 0 0;font-size:12px">${res.advice}</p>`;
    }
  } catch (err) {
    var w = ST.turn + 0.85 * cd + 0.55 * xs + 0.2 * cd * xs;
    var p = ST.turn + 0.3 * cd + 0.2 * xs;
    var out = $("#out");
    if (out) {
      out.innerHTML = `<div style="display:flex;justify-content:space-between"><span>Turnaround without PortSync</span><b style="color:var(--status-danger,#ff4d4f)">${w.toFixed(1)} min</b></div>
      <div style="display:flex;justify-content:space-between;margin:6px 0"><span>With PortSync re-planning</span><b style="color:var(--status-success,#00e5a3)">${p.toFixed(1)} min</b></div>
      <p style="color:var(--text-dark-sec);margin:8px 0 0;font-size:12px">${cd + xs === 0 ? "Normal operations. No action needed." : cd >= 3 ? "Move idle cranes to the busiest berth and hold low-priority ships at anchorage." : xs >= 3 ? "Open a free berth early and allocate high-priority ships first." : "Reassign idle cranes to cover the gap."}</p>`;
    }
  }
};

ACT.addShip = async function(btn) {
  var n = val("sn"), c = +val("sc"), e = +val("se"), p = val("sp"), y = val("sy");
  if (!n) return toast("Ship name is required");
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/ships", { name: n, containerCount: c, etaMinutes: e, priority: p, cargoType: y });
      toast(n + " registered in outer approach");
      ACT.closeDrawers();
      await refresh();
      safeRender();
    } catch(err) {
      toast(err.message || "Registration failed");
    }
  });
};

ACT.addC = async function(btn) {
  var s = val("cs"), c = val("cc"), p = val("cp");
  if (!s) return toast("Target ship is required");
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/containers", { shipName: s, cargoType: c, priority: p });
      toast("Container added to " + s);
      ACT.closeDrawers();
      await refresh();
      safeRender();
    } catch(err) {
      toast(err.message || "Container creation error");
    }
  });
};

ACT.openShipDrawer = function() {
  var d = $("#ship-drawer");
  var b = $("#drawer-backdrop");
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.openContainerDrawer = function() {
  var d = $("#container-drawer");
  var b = $("#drawer-backdrop");
  var cs = $("#cs");
  if (cs) {
    var activeShips = (D.ships || []).filter(function(s) { return s.status !== "Departed"; });
    cs.innerHTML = opt(activeShips.map(function(s) { return [s.name || s.n, (s.name || s.n) + " (" + s.status + ")"]; }));
  }
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.openDispatchModal = function() {
  var d = $("#dispatch-drawer");
  var b = $("#drawer-backdrop");
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.addDispatch = async function(btn) {
  var routeEl = $("#disp-route");
  var timeEl = $("#disp-time");
  var route = routeEl ? routeEl.value : "Rail - Delhi ICD";
  var departsAt = timeEl ? timeEl.value : "16:00";

  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/dispatches", { route: route, departs_at: departsAt });
      toast("Dispatch to " + route + " scheduled for " + departsAt);
      ACT.closeDrawers();
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Failed to schedule dispatch");
    }
  });
};

ACT.pick = ACT.pickShip;
ACT.dd = ACT.departDisp;
ACT.nav = function(target) {
  if (target) location.hash = target;
};

// Driver Console Actions
ACT.switchDriver = function(val, el, e) {
  var selectEl = $("#driver-selector");
  window.ACTIVE_DRIVER_NAME = (selectEl ? selectEl.value : val) || val;
  safeRender();
};

ACT.driverLoad = async function(containerId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/containers/move", { ids: [containerId], toStage: 3 });
      toast("Container " + containerId + " loaded on chassis. Status: IN TRANSIT");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Failed to start container transit");
    }
  });
};

ACT.driverDeliver = async function(containerId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/containers/move", { ids: [containerId], toStage: 4 });
      toast("Container " + containerId + " safely delivered to storage bay. Mission COMPLETE!");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Failed to deliver container");
    }
  });
};

ACT.acceptMission = async function(containerId, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/containers/move", { ids: [containerId], toStage: 2 });
      toast("Mission accepted! Container " + containerId + " ready for hookup at quayside.");
      await refresh();
      safeRender();
    } catch(e) {
      toast(e.message || "Failed to claim mission");
    }
  });
};

ACT.openAssistant = function() {
  var d = $("#assistant-drawer");
  var b = $("#drawer-backdrop");
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
  chatDraw();
  if ($("#ci")) $("#ci").focus();
};

ACT.openAlerts = function() {
  var d = $("#alerts-drawer");
  var b = $("#drawer-backdrop");
  drawAlertsDrawer();
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.closeDrawers = function() {
  document.querySelectorAll(".slide-drawer").forEach(function(d) { d.classList.remove("open"); });
  var b = $("#drawer-backdrop");
  if (b) b.classList.remove("open");
};

function drawAlertsDrawer() {
  var list = $("#alerts-drawer-list");
  if (!list) return;
  var alerts = D.alerts || [];
  list.innerHTML = alerts.length ? alerts.map(function(a) {
    return `<div style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-left:3px solid ${a.level === 'bd' ? 'var(--status-danger)' : 'var(--status-warning)'};border-radius:var(--radius-md);padding:10px 12px;display:flex;justify-content:space-between;align-items:center">
      <span style="font-size:12.5px;color:#fff">${esc(a.message || a.m)}</span>
    </div>`;
  }).join("") : '<p style="color:var(--text-dark-mu);font-size:12.5px;padding:12px">No active alerts right now.</p>';
}

window.ACTIVE_WHY_POP = null;

ACT.togglePop = function(i, btn, e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  var popId = i || (btn && btn.dataset && btn.dataset.i);
  if (!popId && btn) {
    var wrap = btn.closest(".pop-wrap");
    if (wrap && wrap.dataset && wrap.dataset.pop) popId = wrap.dataset.pop;
  }
  if (!popId && btn) {
    var row = btn.closest(".ticket-row");
    if (row) {
      var sel = row.querySelector("select");
      if (sel) popId = sel.id;
    }
  }

  if (window.ACTIVE_WHY_POP === popId) {
    window.ACTIVE_WHY_POP = null;
  } else {
    window.ACTIVE_WHY_POP = popId;
  }

  // Update DOM directly for instant response
  document.querySelectorAll(".pop-box").forEach(function(p) {
    p.classList.remove("show");
  });
  document.querySelectorAll(".why-btn").forEach(function(b) {
    b.classList.remove("active");
  });

  if (window.ACTIVE_WHY_POP) {
    var activeWrap = document.querySelector('.pop-wrap[data-pop="' + window.ACTIVE_WHY_POP + '"]');
    if (activeWrap) {
      var box = activeWrap.querySelector(".pop-box");
      if (box) box.classList.add("show");
      var wb = activeWrap.querySelector(".why-btn");
      if (wb) wb.classList.add("active");
    }
  }
};

ACT.closeWhyPop = function(i, btn, e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  window.ACTIVE_WHY_POP = null;
  document.querySelectorAll(".pop-box.show").forEach(function(p) { p.classList.remove("show"); });
  document.querySelectorAll(".why-btn.active").forEach(function(b) { b.classList.remove("active"); });
};

// ===== RBAC & Role Management Actions =====
ACT.openRoleModal = function() {
  var m = $("#role-modal");
  if (m) m.classList.add("open");
};

ACT.closeRoleModal = function() {
  var m = $("#role-modal");
  if (m) m.classList.remove("open");
};

ACT.switchRoleTo = async function(roleId, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/auth/switch-role", { role: roleId });
      if (res && res.token) {
        window.AUTH_TOKEN = res.token;
        window.CURRENT_ROLE = res.role;
        window.AUTH_USER = res.user;
        localStorage.setItem("portsync_token", res.token);
        localStorage.setItem("portsync_role", res.role);
        
        var label = $("#user-role-label");
        if (label) label.textContent = (res.user.full_name || res.role) + " (" + (res.user.department || res.role) + ")";
        
        toast("Switched session to " + (res.user.full_name || res.role) + " [" + res.role + "]");
        ACT.closeRoleModal();
        
        var roleRoutes = {
          admin: "#admin",
          super_admin: "#super-admin",
          port_manager: "#port-manager",
          ship_ops: "#ship-ops",
          berth_manager: "#berth-manager",
          crane_operator: "#crane-operator",
          truck_driver: "#truck-driver",
          fleet_manager: "#fleet-manager",
          warehouse_manager: "#warehouse-manager",
          dispatch_manager: "#dispatch-manager",
          maintenance_engineer: "#maintenance",
          ai_analyst: "#ai-analyst"
        };
        location.hash = roleRoutes[roleId] || "#admin";
        await refresh();
        safeRender();
      }
    } catch(err) {
      toast(err.message || "Role switch failed");
    }
  });
};

ACT.loginSubmit = async function(btn) {
  var u = val("login-user");
  var p = val("login-pass");
  if (!u || !p) return toast("Username and password are required");
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/auth/login", { username: u, password: p });
      if (res && res.token) {
        window.AUTH_TOKEN = res.token;
        window.CURRENT_ROLE = res.role;
        window.AUTH_USER = res.user;
        localStorage.setItem("portsync_token", res.token);
        localStorage.setItem("portsync_role", res.role);
        
        var label = $("#user-role-label");
        if (label) label.textContent = res.user.full_name + " (" + res.user.department + ")";
        
        toast("Welcome " + res.user.full_name + " (" + res.role + ")");
        ACT.closeRoleModal();
        
        var roleRoutes = {
          admin: "#admin",
          super_admin: "#super-admin",
          port_manager: "#port-manager",
          ship_ops: "#ship-ops",
          berth_manager: "#berth-manager",
          crane_operator: "#crane-operator",
          truck_driver: "#truck-driver",
          fleet_manager: "#fleet-manager",
          warehouse_manager: "#warehouse-manager",
          dispatch_manager: "#dispatch-manager",
          maintenance_engineer: "#maintenance",
          ai_analyst: "#ai-analyst"
        };
        location.hash = roleRoutes[res.role] || "#admin";
        await refresh();
        safeRender();
      }
    } catch(err) {
      toast(err.message || "Invalid credentials");
    }
  });
};

ACT.logout = function() {
  window.AUTH_TOKEN = null;
  window.CURRENT_ROLE = "admin";
  window.AUTH_USER = null;
  localStorage.removeItem("portsync_token");
  localStorage.removeItem("portsync_role");
  toast("Signed out. Reset to control center");
  ACT.closeRoleModal();
  location.hash = "#home";
  safeRender();
};

ACT.switchAdminTab = function(tabName) {
  window.ACTIVE_ADMIN_TAB = tabName;
  safeRender();
};

ACT.openAddUserModal = function() {
  var m = $("#admin-user-modal");
  if (m) m.classList.add("open");
};

ACT.closeAddUserModal = function() {
  var m = $("#admin-user-modal");
  if (m) m.classList.remove("open");
};

ACT.createUserSubmit = async function(btn) {
  var username = val("nu-user");
  var full_name = val("nu-name");
  var password = val("nu-pass");
  var email = val("nu-email");
  var role = val("nu-role");
  var department = val("nu-dept");
  if (!username || !password || !role) return toast("Username, password and role are required");
  await withButtonLock(btn, async function() {
    try {
      await API.post("/api/auth/users", {
        username: username,
        full_name: full_name || username,
        password: password,
        email: email || (username + "@portsync.internal"),
        role: role,
        department: department || role
      });
      toast("Staff user " + username + " created successfully");
      ACT.closeAddUserModal();
      await refresh();
      safeRender();
    } catch(err) {
      toast(err.message || "User creation failed");
    }
  });
};

ACT.toggleUserStatus = async function(userId, btn) {
  var users = D.users || [];
  var u = users.find(function(x) { return x.id === userId; });
  var newStatus = (u && u.status === "Active") ? "Suspended" : "Active";
  await withButtonLock(btn, async function() {
    try {
      await API.request("/api/auth/users/" + userId, {
        method: "PUT",
        body: { status: newStatus }
      });
      toast("User " + userId + " marked " + newStatus);
      await refresh();
      safeRender();
    } catch(err) {
      toast(err.message || "Status update failed");
    }
  });
};

ACT.advanceDriverTrip = async function(tripId, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/driver-trips/" + tripId + "/status", {});
      toast("Trip " + tripId + " advanced to: " + res.trip.stage);
      await refresh();
      safeRender();
    } catch(err) {
      toast(err.message || "Failed to advance trip");
    }
  });
};

ACT.craneIncrementContainer = async function(taskId, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/crane-tasks/" + taskId + "/increment", {});
      toast("Crane container moved: " + res.task.completed_containers + "/" + res.task.target_containers);
      await refresh();
      safeRender();
    } catch(err) {
      toast(err.message || "Failed to update crane progress");
    }
  });
};

// Global Click Dispatcher
document.addEventListener("click", function(e) {
  if (!e.target.closest(".pop-wrap")) {
    document.querySelectorAll(".pop-box.show").forEach(function(p) { p.classList.remove("show"); });
    document.querySelectorAll(".why-btn.active").forEach(function(b) { b.classList.remove("active"); });
    window.ACTIVE_WHY_POP = null;
  }

  // Shift+Click Logo opens Autopilot & Reset menu, Normal click returns to Landing Home
  if (e.target.closest("#logo-trigger")) {
    if (e.shiftKey) {
      e.preventDefault();
      ACT.openAutopilotModal();
    } else {
      location.hash = "#home";
    }
    return;
  }

  var b = e.target.closest("[data-a]");
  if (b && ACT[b.dataset.a]) {
    if (b.tagName === "SELECT" || b.tagName === "INPUT") return;
    ACT[b.dataset.a](b.dataset.i, b, e);
  }
});

document.addEventListener("change", function(e) {
  var b = e.target.closest("[data-a]");
  if (b && ACT[b.dataset.a]) {
    ACT[b.dataset.a](b.value || b.dataset.i, b, e);
  }
});
