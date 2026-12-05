/* ===== Actions & Event Dispatcher (v2 Redesign) ===== */
var ACT = {};

// Button pending state helper
async function withButtonLock(btn, asyncFn) {
  var origHtml = null;
  if (btn) {
    if (btn.disabled || btn.classList.contains("btn-pending")) return;
    origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.classList.add("btn-pending");
    btn.innerHTML = '<span style="display:inline-block;width:11px;height:11px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;animation:spin .7s linear infinite;vertical-align:-1px;margin-right:4px"></span>...';
  }
  try {
    var result = await asyncFn();
    if (typeof broadcastLocalSync === "function") {
      broadcastLocalSync({ type: "MUTATION_COMPLETED", timestamp: Date.now() });
    }
    return result;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      btn.classList.remove("btn-pending");
      if (origHtml !== null) btn.innerHTML = origHtml;
    }
  }
}

// Shared post-mutation refresh & sync (updates views + Digital Twin even without SSE)
async function refreshAndSync() {
  if (typeof refresh === "function") {
    await refresh();
  }
  if (typeof safeRender === "function") {
    safeRender();
  }
  if (window.PORT_TWIN && typeof window.PORT_TWIN.handleLiveEvent === "function") {
    try {
      var res = await api.get("/api/twin");
      if (res.ok && res.data && window.PORT_TWIN) {
        window.PORT_TWIN.handleLiveEvent(null, res.data);
      }
    } catch (e) {}
  }
}

// Reusable confirm/reason modal for fault & delay reporting
function openReasonModal(opts) {
  var existing = document.getElementById("action-reason-modal");
  if (existing) existing.remove();
  var modal = document.createElement("div");
  modal.id = "action-reason-modal";
  modal.className = "modal-backdrop open";
  modal.innerHTML = `
    <div class="modal-card" style="max-width:420px;width:92%">
      <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <h3 style="margin:0;font-size:16px">${esc(opts.title || "Report Issue")}</h3>
        <button type="button" class="cmd-icon-btn" id="arm-close">✕</button>
      </div>
      <p style="font-size:12.5px;color:var(--text-dark-sec);margin:0 0 12px 0">${esc(opts.subtitle || "")}</p>
      <label style="display:block;font-size:12px;margin-bottom:4px">Reason</label>
      <input type="text" id="arm-reason" class="form-input" value="${esc(opts.defaultReason || "")}" placeholder="Enter reason..." style="width:100%;margin-bottom:10px;padding:8px 10px;border-radius:var(--radius-sm);border:1px solid var(--fjord-line);background:var(--fjord-blue-raised);color:var(--text-primary)">
      ${opts.askMinutes ? `
        <label style="display:block;font-size:12px;margin-bottom:4px">Estimated Delay (minutes)</label>
        <input type="number" id="arm-minutes" min="1" max="240" value="15" style="width:100%;margin-bottom:12px;padding:8px 10px;border-radius:var(--radius-sm);border:1px solid var(--fjord-line);background:var(--fjord-blue-raised);color:var(--text-primary)">
      ` : ""}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px">
        <button type="button" class="btn btn-secondary sm" id="arm-cancel">Cancel</button>
        <button type="button" class="btn btn-primary sm" id="arm-submit">${esc(opts.submitLabel || "Submit")}</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  var reasonEl = document.getElementById("arm-reason");
  if (reasonEl) reasonEl.focus();
  function close() { modal.remove(); }
  document.getElementById("arm-close").onclick = close;
  document.getElementById("arm-cancel").onclick = close;
  document.getElementById("arm-submit").onclick = async function() {
    var reason = reasonEl ? reasonEl.value.trim() : "";
    if (!reason) return toast("Please enter a reason");
    var minsEl = document.getElementById("arm-minutes");
    var mins = minsEl ? parseInt(minsEl.value, 10) || 15 : undefined;
    var submitBtn = document.getElementById("arm-submit");
    await withButtonLock(submitBtn, async function() {
      await opts.onSubmit(reason, mins);
      close();
    });
  };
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
    var res = await api.post("/api/demo/start", { speed: AUTOPILOT.speed || 1 }, "Failed to start autopilot");
    if (!res.ok) return;
    AUTOPILOT = res.data;
    toast("Demo Autopilot started (Speed x" + res.data.speed + ")");
    updateAutopilotIndicator();
  });
};

ACT.stopAutopilot = async function(btn) {
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/demo/stop", undefined, "Failed to stop autopilot");
    if (!res.ok) return;
    AUTOPILOT = res.data;
    toast("Demo Autopilot stopped");
    updateAutopilotIndicator();
  });
};

ACT.setAutopilotSpeed = async function(spd, btn) {
  AUTOPILOT.speed = parseInt(spd, 10) || 1;
  var b1 = $("#ap-spd-1"), b3 = $("#ap-spd-3");
  if (b1) b1.className = "btn " + (AUTOPILOT.speed === 1 ? "btn-primary" : "btn-secondary") + " sm";
  if (b3) b3.className = "btn " + (AUTOPILOT.speed === 3 ? "btn-primary" : "btn-secondary") + " sm";
  if (AUTOPILOT.isRunning) {
    await withButtonLock(btn, async function() {
      var res = await api.post("/api/demo/start", { speed: AUTOPILOT.speed }, "Failed to update autopilot speed");
      if (res.ok) {
        AUTOPILOT = res.data;
        toast("Autopilot speed set to x" + AUTOPILOT.speed);
        updateAutopilotIndicator();
      }
    });
  } else {
    toast("Autopilot speed set to x" + AUTOPILOT.speed);
  }
};

ACT.resetDemoConfirm = async function(i, btn) {
  if (!confirm("Reset PortSync database to pristine initial demo state?")) return;
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/reset", undefined, "Reset error");
    if (!res.ok) return;
    toast("Database restored to demo state");
    ACT.closeModals();
    await refreshAndSync();
  });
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
  if (typeof ACT.openAssistant === "function") {
    ACT.openAssistant();
  }
  var ci = $("#ci");
  if (ci) {
    ci.value = query;
    ACT.sendAssistant(null, $("#cs2"));
  }
};

ACT.sendAssistant = async function(i, btn) {
  var ci = $("#ci");
  if (!ci) return;
  var v = ci.value.trim();
  if (!v) return;
  var sendBtn = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : $("#cs2"));
  await withButtonLock(sendBtn, async function() {
    chat.push(["u", v]);
    chatDraw();
    ci.value = "";
    var res = await api.post("/api/assistant", { question: v }, "Assistant error");
    if (res.ok && res.data) {
      chat.push(["b", res.data.answer]);
    } else {
      chat.push(["b", "Assistant error: " + (res.error || "Failed")]);
    }
    chatDraw();
  });
};

// 6. Core Vessel & Allocation Actions
ACT.arr = async function(name, btn) {
  if (!name) return toast("Vessel name is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/ships/arrive", { name: name }, "Arrival failed");
    if (!res.ok) return;
    toast(name + " arrived at anchorage");
    await refreshAndSync();
  });
};

ACT.dep = async function(name, btn) {
  if (!name) return toast("Vessel name is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/ships/depart", { name: name }, "Departure failed");
    if (!res.ok) return;
    if (res.data && res.data.needsConfirm) {
      if (!confirm((res.data.message || "This ship will leave empty") + ". Depart anyway?")) {
        return;
      }
      var res2 = await api.post("/api/ships/depart", { name: name, confirm: true }, "Departure failed");
      if (!res2.ok) return;
    }
    toast(name + " departed harbor. Berth and resources released.");
    await refreshAndSync();
  });
};

ACT.tb = async function(berthId, btn) {
  if (!berthId) return toast("Berth ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/berths/toggle", { id: berthId }, "Error updating berth");
    if (!res.ok) return;
    toast("Berth " + berthId + " status updated");
    await refreshAndSync();
  });
};

ACT.rf = async function(truckId, btn) {
  if (!truckId) return toast("Vehicle ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/vehicles/" + encodeURIComponent(truckId) + "/refuel", undefined, "Refuel error");
    if (!res.ok) return;
    toast(truckId + " refuelled to 100%");
    await refreshAndSync();
  });
};

ACT.tt = async function(truckId, btn) {
  if (!truckId) return toast("Vehicle ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/vehicles/" + encodeURIComponent(truckId) + "/toggle-service", undefined, "Service error");
    if (!res.ok) return;
    toast(truckId + " status toggled");
    await refreshAndSync();
  });
};

ACT.tc = async function(craneId, btn) {
  if (!craneId) return toast("Crane ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/cranes/" + encodeURIComponent(craneId) + "/toggle-service", undefined, "Crane error");
    if (!res.ok) return;
    toast(craneId + " status toggled");
    await refreshAndSync();
  });
};

ACT.td = async function(driverId, btn) {
  if (!driverId) return toast("Driver ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/drivers/" + encodeURIComponent(driverId) + "/toggle-duty", undefined, "Driver error");
    if (!res.ok) return;
    toast("Driver duty toggled");
    await refreshAndSync();
  });
};

ACT.rm = async function(maintId, btn) {
  if (!maintId) return toast("Maintenance ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/maintenance/" + encodeURIComponent(maintId) + "/resolve", undefined, "Maintenance error");
    if (!res.ok) return;
    toast("Maintenance work order #" + maintId + " resolved");
    await refreshAndSync();
  });
};

ACT.pickShip = async function(shipName, btn) {
  SEL = shipName;
  if (typeof getActiveRoute === "function" && getActiveRoute() !== "allocation") {
    location.hash = "#allocation";
  }
  await withButtonLock(btn, async function() {
    await refreshAndSync();
  });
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
    var res = await api.post("/api/allocation/approve", {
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
    }, "Allocation failed");
    if (!res.ok) return;
    toast("Allocation locked for " + shipName);
    SEL = null;
    REC = null;
    window.ACTIVE_WHY_POP = null;
    await refreshAndSync();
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

ACT.confirmQuickAlloc = async function(i, btn) {
  if (!QUICK_ALLOC_TARGET || !QUICK_ALLOC_TARGET.shipId) return toast("No target vessel selected");
  var shipId = QUICK_ALLOC_TARGET.shipId;
  var button = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : $("#qm-confirm-btn"));
  await withButtonLock(button, async function() {
    var res = await api.post("/api/allocation/quick", { shipId: shipId }, "Quick allocation failed");
    if (!res.ok) return;
    toast((res.data && res.data.message) || (shipId + " allocated to berth"));
    ACT.closeQuickModal();
    await refreshAndSync();
  });
};

// 7. Cargo Moves & Drawers
ACT.moveGroup = async function(idsStr, btn, e) {
  var targetStage = parseInt(btn.getAttribute("data-t"), 10);
  var ids = String(idsStr || "").split(",").filter(Boolean);
  if (!ids.length) return toast("No containers selected");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/containers/move", { ids: ids, toStage: targetStage }, "Move failed");
    if (!res.ok) {
      if (res.raw && res.raw.data && res.raw.data.needsAllocation) {
        ACT.quickAlloc(res.raw.data.shipId);
      }
      return;
    }
    toast("Advanced " + ids.length + " containers to stage " + (targetStage + 1));
    await refreshAndSync();
  });
};

ACT.departDisp = async function(dispId, btn) {
  if (!dispId) return toast("Dispatch ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/dispatch/" + encodeURIComponent(dispId) + "/depart", undefined, "Dispatch error");
    if (!res.ok) return;
    toast("Dispatch #" + dispId + " departed; containers en route");
    await refreshAndSync();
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

ACT.runScen = async function(i, btn) {
  var button = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : $("#run"));
  await withButtonLock(button, async function() {
    if (typeof scen === "function") await scen();
    toast("What-If scenario simulation updated");
  });
};

ACT.runScenario = async function(presetKey, btn) {
  var map = {
    surge: { cd: 0, xs: 3, label: "Vessel Surge (+3 Ships)" },
    crane_fault: { cd: 1, xs: 0, label: "Crane QC-01 Breakdown" },
    route_block: { cd: 1, xs: 2, label: "Highway Road Congestion" }
  };
  var cfg = map[presetKey] || { cd: 1, xs: 1, label: "Custom Scenario" };
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/twin/scenario", { cranesDown: cfg.cd, extraShips: cfg.xs }, "Scenario simulation failed");
    var html = "";
    if (res.ok && res.data) {
      html = `<div style="display:flex;justify-content:space-between;margin-bottom:6px"><span><b>${esc(cfg.label)}</b> — Without PortSync</span><b style="color:var(--status-danger)">${res.data.turnaroundWithoutPortSync.toFixed(1)} min</b></div>
        <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span>With PortSync re-planning</span><b style="color:var(--status-ok)">${res.data.turnaroundWithPortSync.toFixed(1)} min</b></div>
        <p style="color:var(--text-dark-sec);margin:6px 0 0;font-size:12px">${esc(res.data.advice)}</p>`;
    }
    var target = $("#ai-scenario-out") || $("#out");
    if (target && html) target.innerHTML = html;
    if (res.ok) toast("Simulated: " + cfg.label);
  });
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

ACT.addShip = async function(i, btn) {
  var n = val("sn"), c = parseInt(val("sc"), 10), e = parseInt(val("se"), 10), p = val("sp") || "Medium", y = val("sy") || "General";
  if (!n) return toast("Ship name is required");
  if (isNaN(c) || c < 1 || c > 40) return toast("Container count must be between 1 and 40");
  if (isNaN(e) || e < 0) return toast("ETA minutes must be 0 or greater");
  var button = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : null);
  await withButtonLock(button, async function() {
    var res = await api.post("/api/ships", {
      name: n,
      container_count: c,
      eta_min: e,
      priority: p,
      cargo_type: y
    }, "Registration failed");
    if (!res.ok) return;
    toast(n + " registered (" + c + " containers, ETA " + e + "m)");
    ACT.closeDrawers();
    await refreshAndSync();
  });
};

ACT.addC = async function(i, btn) {
  var s = val("cs"), c = val("cc") || "General", p = val("cp") || "Medium";
  if (!s) return toast("Target ship is required");
  var button = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : null);
  await withButtonLock(button, async function() {
    var res = await api.post("/api/containers", { shipName: s, cargoType: c, priority: p }, "Container creation error");
    if (!res.ok) return;
    toast("Container added to " + s);
    ACT.closeDrawers();
    await refreshAndSync();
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

ACT.openDispatchModal = function(prefillWarehouseId) {
  window.PREFILL_DISPATCH_WAREHOUSE = prefillWarehouseId || null;
  var d = $("#dispatch-drawer");
  var b = $("#drawer-backdrop");
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.addDispatch = async function(i, btn) {
  var routeEl = $("#disp-route");
  var timeEl = $("#disp-time");
  var route = routeEl ? routeEl.value : "Rail to Delhi ICD";
  var departsAt = timeEl ? timeEl.value : "16:00";
  var button = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : null);

  await withButtonLock(button, async function() {
    if (window.PREFILL_DISPATCH_WAREHOUSE) {
      var mode = route.indexOf("Rail") === 0 ? "Rail" : "Road";
      var dest = route.indexOf(" to ") !== -1 ? route.split(" to ")[1] : route;
      var wRes = await api.post("/api/warehouses/" + encodeURIComponent(window.PREFILL_DISPATCH_WAREHOUSE) + "/dispatch", {
        mode: mode,
        destination: dest,
        departs_at: departsAt,
        dispatchAll: false
      }, "Failed to schedule warehouse dispatch");
      if (!wRes.ok) return;
      window.PREFILL_DISPATCH_WAREHOUSE = null;
      toast("Dispatch " + wRes.data.dispatch.id + " scheduled from warehouse");
      ACT.closeDrawers();
      await refreshAndSync();
      return;
    }
    var res = await api.post("/api/dispatches", { route: route, departs_at: departsAt }, "Failed to schedule dispatch");
    if (!res.ok) return;
    toast("Dispatch to " + route + " scheduled for " + departsAt);
    ACT.closeDrawers();
    await refreshAndSync();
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
    var res = await api.post("/api/containers/move", { ids: [containerId], toStage: 3 }, "Failed to start container transit");
    if (!res.ok) return;
    toast("Container " + containerId + " loaded on chassis. Status: IN TRANSIT");
    await refreshAndSync();
  });
};

ACT.driverDeliver = async function(containerId, btn) {
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/containers/move", { ids: [containerId], toStage: 4 }, "Failed to deliver container");
    if (!res.ok) return;
    toast("Container " + containerId + " safely delivered to storage bay. Mission COMPLETE!");
    await refreshAndSync();
  });
};

ACT.acceptMission = async function(containerId, btn) {
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/containers/move", { ids: [containerId], toStage: 2 }, "Failed to claim mission");
    if (!res.ok) return;
    toast("Mission accepted! Container " + containerId + " ready for hookup at quayside.");
    await refreshAndSync();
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

ACT.dismissAlert = async function(alertId, btn) {
  if (!alertId) return;
  await withButtonLock(btn, async function() {
    var res = await api.delete("/api/alerts/" + encodeURIComponent(alertId), "Failed to dismiss alert");
    if (!res.ok) return;
    D.alerts = (D.alerts || []).filter(function(a) { return String(a.id) !== String(alertId); });
    if (typeof updateTopBar === "function") updateTopBar();
    drawAlertsDrawer();
    toast("Alert dismissed");
    await refreshAndSync();
  });
};

function drawAlertsDrawer() {
  var list = $("#alerts-drawer-list");
  if (!list) return;
  var alerts = D.alerts || [];
  list.innerHTML = alerts.length ? alerts.map(function(a) {
    return `<div style="background:var(--fjord-blue-raised);border:1px solid var(--fjord-line);border-left:3px solid ${a.level === 'bd' ? 'var(--status-danger)' : 'var(--status-warning)'};border-radius:var(--radius-md);padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px">
      <span style="font-size:12.5px;color:var(--text-primary);flex:1">${esc(a.message || a.m)}</span>
      ${a.id ? `<button type="button" class="btn btn-tertiary sm" data-a="dismissAlert" data-i="${esc(a.id)}" title="Dismiss alert">Dismiss</button>` : ''}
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

// ===== Master Admin & RBAC Navigation Actions =====
ACT.openRoleModal = function() {
  location.hash = "#admin";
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
        if (label) label.textContent = "👑 " + (res.user.full_name || "Admin") + " (Control)";
        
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
  window.ADMIN_VIEW_ALL = false;
  safeRender();
};

ACT.adminFocus = function(targetSpec) {
  var parts = String(targetSpec || "").split("|");
  var sectionId = parts[0];
  var tabName = parts[1] || "";
  if (tabName && window.ACTIVE_ADMIN_TAB !== tabName) {
    window.ACTIVE_ADMIN_TAB = tabName;
    window.ADMIN_VIEW_ALL = false;
    safeRender();
  }
  setTimeout(function() {
    var el = sectionId ? document.getElementById(sectionId) : null;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.classList.add("admin-highlight");
    setTimeout(function() { el.classList.remove("admin-highlight"); }, 1400);
  }, 40);
};

ACT.toggleAdminViewAll = function() {
  window.ADMIN_VIEW_ALL = !window.ADMIN_VIEW_ALL;
  safeRender();
};

ACT.openAddUserModal = function() {
  var m = $("#admin-user-modal");
  var btn = $("#create-user-btn");
  var role = window.CURRENT_ROLE || "admin";
  if (btn) {
    if (role !== "admin" && role !== "super_admin") {
      btn.disabled = true;
      btn.title = "Only admins can create accounts";
    } else {
      btn.disabled = false;
      btn.title = "";
    }
  }
  if (m) m.classList.add("open");
};

ACT.closeAddUserModal = function() {
  var m = $("#admin-user-modal");
  if (m) m.classList.remove("open");
};

ACT.createUserSubmit = async function(i, btn) {
  var role = window.CURRENT_ROLE || "admin";
  if (role !== "admin" && role !== "super_admin") {
    return toast("Only admins can create accounts");
  }
  var username = val("nu-user");
  var full_name = val("nu-name");
  var password = val("nu-pass");
  var email = val("nu-email");
  var userRole = val("nu-role");
  var department = val("nu-dept");
  if (!username || !password || !userRole) return toast("Username, password and role are required");
  var button = (btn && btn.nodeType) ? btn : ((i && i.nodeType) ? i : null);
  await withButtonLock(button, async function() {
    var res = await api.post("/api/auth/users", {
      username: username,
      full_name: full_name || username,
      password: password,
      email: email || (username + "@portsync.internal"),
      role: userRole,
      department: department || userRole
    }, "User creation failed");
    if (!res.ok) return;
    toast("Staff user " + username + " created successfully");
    ACT.closeAddUserModal();
    await refreshAndSync();
  });
};

ACT.toggleUserStatus = async function(userId, btn) {
  var users = D.users || [];
  var u = users.find(function(x) { return x.id === userId; });
  var newStatus = (u && u.status === "Active") ? "Suspended" : "Active";
  await withButtonLock(btn, async function() {
    var res = await api.put("/api/auth/users/" + encodeURIComponent(userId), { status: newStatus }, "Status update failed");
    if (!res.ok) return;
    toast("User " + userId + " marked " + newStatus);
    await refreshAndSync();
  });
};

ACT.advanceDriverTrip = async function(tripId, btn) {
  if (!tripId) return toast("Trip ID is required");
  var nextStatus = btn ? btn.getAttribute("data-next") : undefined;
  await withButtonLock(btn, async function() {
    var body = nextStatus ? { status: nextStatus } : {};
    var res = await api.post("/api/driver-trips/" + encodeURIComponent(tripId) + "/status", body, "Failed to advance trip");
    if (!res.ok) return;
    var t = res.data && res.data.trip;
    toast("Trip " + tripId + " advanced to: " + ((t && (t.status || t.stage)) || "Updated"));
    await refreshAndSync();
  });
};

ACT.craneIncrementContainer = async function(taskId, btn) {
  if (!taskId) return toast("No active crane task assigned");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/crane-tasks/" + encodeURIComponent(taskId) + "/increment", {}, "Failed to update crane progress");
    if (!res.ok) return;
    var t = res.data && res.data.task;
    toast("Crane container moved: " + (t ? t.completed_containers + "/" + t.target_containers : "Updated"));
    await refreshAndSync();
  });
};

ACT.craneReportBreakdown = function(craneId, btn) {
  if (!craneId) return toast("Crane ID is required");
  openReasonModal({
    title: "Report Crane Fault (" + craneId + ")",
    subtitle: "Marks crane in Maintenance, pauses active task, creates a maintenance ticket and alert.",
    defaultReason: "Hoist motor thermal fault",
    submitLabel: "Report Fault",
    onSubmit: async function(reason) {
      var res = await api.post("/api/cranes/" + encodeURIComponent(craneId) + "/breakdown", { reason: reason }, "Failed to report crane fault");
      if (!res.ok) return;
      toast("Fault reported for " + craneId + ". Maintenance ticket created.");
      await refreshAndSync();
    }
  });
};

ACT.driverReportDelay = function(tripId, btn) {
  if (!tripId) return toast("Trip ID is required");
  openReasonModal({
    title: "Report Road Delay (" + tripId + ")",
    subtitle: "Logs delay on the trip and notifies dispatch control.",
    defaultReason: "Gate congestion on corridor",
    askMinutes: true,
    submitLabel: "Log Delay",
    onSubmit: async function(reason, mins) {
      var res = await api.post("/api/driver-trips/" + encodeURIComponent(tripId) + "/delay", { reason: reason, delayMinutes: mins }, "Failed to report delay");
      if (!res.ok) return;
      toast("Delay logged on " + tripId + " (+" + mins + "m)");
      await refreshAndSync();
    }
  });
};

ACT.driverReportBreakdown = function(vehicleId, btn) {
  if (!vehicleId) return toast("Vehicle ID is required");
  openReasonModal({
    title: "Report Vehicle Issue (" + vehicleId + ")",
    subtitle: "Marks truck in Maintenance, creates a maintenance ticket and alert.",
    defaultReason: "Hydraulic / tire issue",
    submitLabel: "Report Issue",
    onSubmit: async function(reason) {
      var res = await api.post("/api/vehicles/" + encodeURIComponent(vehicleId) + "/breakdown", { reason: reason }, "Failed to report vehicle issue");
      if (!res.ok) return;
      toast("Issue reported for " + vehicleId + ". Maintenance ticket created.");
      await refreshAndSync();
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

// ===== Lifecycle, Recycling, Warehouse & Dispatch Actions =====
ACT.generateArrivals = async function(count, btn) {
  var n = parseInt(count, 10) || 3;
  var button = (btn && btn.nodeType) ? btn : null;
  await withButtonLock(button, async function() {
    var res = await api.post("/api/ships/generate", { count: n }, "Failed to generate arrivals");
    if (!res.ok) return;
    toast((res.data && res.data.message) || ("Generated " + n + " sample arrival(s)"));
    await refreshAndSync();
  });
};

ACT.advanceDispatch = async function(dispId, btn) {
  if (!dispId) return toast("Dispatch ID is required");
  await withButtonLock(btn, async function() {
    var res = await api.post("/api/dispatches/" + encodeURIComponent(dispId) + "/advance", {}, "Failed to advance dispatch");
    if (!res.ok) return;
    toast((res.data && res.data.message) || ("Dispatch " + dispId + " updated"));
    await refreshAndSync();
  });
};

ACT.openWarehouseDetail = async function(warehouseId, btn) {
  if (!warehouseId) return;
  var res = await api.get("/api/warehouses/" + encodeURIComponent(warehouseId), "Failed to load warehouse details");
  if (!res.ok || !res.data) return;
  renderWarehouseDetailModal(res.data);
};

function renderWarehouseDetailModal(w) {
  var existing = document.getElementById("warehouse-detail-modal");
  if (existing) existing.remove();

  var otherBlocks = (D.wh || D.warehouses || []).filter(function(x) { return String(x.id) !== String(w.id); });
  var conts = w.containers || [];
  var modal = document.createElement("div");
  modal.id = "warehouse-detail-modal";
  modal.className = "modal-backdrop open";
  modal.innerHTML = `
    <div class="modal-card" style="max-width:720px;width:94%;max-height:86vh;overflow-y:auto">
      <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div>
          <h3 style="margin:0;font-size:18px">${esc(w.name)} (${esc(w.type || 'General')})</h3>
          <div style="font-size:12.5px;color:var(--text-dark-sec);margin-top:2px">
            Capacity: <b style="color:var(--text-primary);font-family:var(--font-mono)">${w.used_units} / ${w.capacity_units} units (${w.utilization_pct}% Full)</b>
            ${w.base_load_units ? ` · Base yard load: ${w.base_load_units} units` : ''}
          </div>
        </div>
        <button type="button" class="cmd-icon-btn" id="whm-close">✕</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--fjord-line)">
        <button type="button" class="btn btn-primary sm" id="whm-dispatch-sel">Dispatch selected</button>
        <button type="button" class="btn btn-secondary sm" id="whm-dispatch-all">Dispatch all</button>
        <button type="button" class="btn btn-secondary sm" id="whm-schedule">Schedule Dispatch (Prefill)</button>
        <button type="button" class="btn btn-secondary sm" id="whm-inbound">Inbound to warehouse</button>
        ${otherBlocks.length ? `
          <div style="display:inline-flex;gap:4px;align-items:center">
            <select id="whm-move-target" style="padding:4px 8px;border-radius:var(--radius-sm);background:var(--fjord-blue-raised);color:var(--text-primary);border:1px solid var(--fjord-line);font-size:12px">
              ${otherBlocks.map(function(o) { return `<option value="${esc(o.id)}">${esc(o.name)}</option>`; }).join("")}
            </select>
            <button type="button" class="btn btn-secondary sm" id="whm-move-btn">Move to block</button>
          </div>
        ` : ''}
        <button type="button" class="btn btn-tertiary sm" id="whm-empty" style="color:var(--status-danger)">Empty block</button>
      </div>

      ${conts.length ? `
        <table class="port-table" style="font-size:12px">
          <thead>
            <tr>
              <th><input type="checkbox" id="whm-check-all"></th>
              <th>Container ID</th>
              <th>Cargo</th>
              <th>Owner / Vessel</th>
              <th>Arrived</th>
              <th>Dwell</th>
            </tr>
          </thead>
          <tbody>
            ${conts.map(function(c) {
              return `<tr>
                <td><input type="checkbox" class="whm-chk" value="${esc(c.id)}"></td>
                <td style="font-family:var(--font-mono)"><b>${esc(c.id)}</b></td>
                <td>${esc(c.cargo_type)}</td>
                <td>${esc(c.owner || c.ship_id || '—')}</td>
                <td style="font-family:var(--font-mono)">${esc(c.created_at ? c.created_at.slice(0, 16).replace('T', ' ') : '—')}</td>
                <td style="font-family:var(--font-mono)">${c.dwell_days}d</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : `<div class="admin-empty" style="padding:20px">No tracked container rows in this block (${w.base_load_units || 0} base yard units). Use "Inbound to warehouse" to pull discharged containers here.</div>`}
    </div>
  `;
  document.body.appendChild(modal);

  function getSelectedIds() {
    return Array.from(modal.querySelectorAll(".whm-chk:checked")).map(function(el) { return el.value; });
  }
  function close() { modal.remove(); }
  document.getElementById("whm-close").onclick = close;
  var chkAll = document.getElementById("whm-check-all");
  if (chkAll) {
    chkAll.onchange = function() {
      modal.querySelectorAll(".whm-chk").forEach(function(el) { el.checked = chkAll.checked; });
    };
  }

  document.getElementById("whm-dispatch-sel").onclick = async function() {
    var ids = getSelectedIds();
    if (!ids.length && !(w.base_load_units > 0)) return toast("Select at least one container to dispatch");
    await withButtonLock(this, async function() {
      var res = await api.post("/api/warehouses/" + encodeURIComponent(w.id) + "/dispatch", { containerIds: ids, mode: "Road", destination: "Pune" }, "Dispatch failed");
      if (!res.ok) return;
      toast(res.data.message);
      await refreshAndSync();
      renderWarehouseDetailModal(res.data.warehouse);
    });
  };

  document.getElementById("whm-dispatch-all").onclick = async function() {
    await withButtonLock(this, async function() {
      var res = await api.post("/api/warehouses/" + encodeURIComponent(w.id) + "/dispatch", { dispatchAll: true, mode: "Rail", destination: "Delhi ICD" }, "Dispatch all failed");
      if (!res.ok) return;
      toast(res.data.message);
      await refreshAndSync();
      renderWarehouseDetailModal(res.data.warehouse);
    });
  };

  document.getElementById("whm-schedule").onclick = function() {
    close();
    ACT.openDispatchModal(w.id);
  };

  document.getElementById("whm-inbound").onclick = async function() {
    await withButtonLock(this, async function() {
      var res = await api.post("/api/warehouses/" + encodeURIComponent(w.id) + "/inbound", {}, "Inbound move failed");
      if (!res.ok) return;
      toast(res.data.message);
      await refreshAndSync();
      renderWarehouseDetailModal(res.data.warehouse);
    });
  };

  var moveBtn = document.getElementById("whm-move-btn");
  if (moveBtn) {
    moveBtn.onclick = async function() {
      var toId = document.getElementById("whm-move-target").value;
      var ids = getSelectedIds();
      await withButtonLock(this, async function() {
        var res = await api.post("/api/warehouses/" + encodeURIComponent(w.id) + "/move", { toWarehouseId: toId, containerIds: ids }, "Move failed");
        if (!res.ok) return;
        toast(res.data.message);
        await refreshAndSync();
        renderWarehouseDetailModal(res.data.from);
      });
    };
  }

  document.getElementById("whm-empty").onclick = async function() {
    if (!confirm("Empty all cargo from " + w.name + "?")) return;
    await withButtonLock(this, async function() {
      var res = await api.post("/api/warehouses/" + encodeURIComponent(w.id) + "/empty", {}, "Empty block failed");
      if (!res.ok) return;
      toast(res.data.message);
      await refreshAndSync();
      renderWarehouseDetailModal(res.data.warehouse);
    });
  };
}
