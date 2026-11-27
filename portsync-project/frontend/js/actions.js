/* ===== Actions wired to PortSync API (v2) ===== */
var ACT = {};

// Helper for button pending state
async function withButtonLock(btn, asyncFn) {
  if (btn && btn.disabled) return;
  var origText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.classList.add('pending');
  }
  try {
    return await asyncFn();
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('pending');
      btn.textContent = origText;
    }
  }
}

ACT.pick = async function(n, btn) {
  SEL = n;
  location.hash = "#allocation";
  await withButtonLock(btn, async function() {
    try {
      REC = await API.get("/api/allocation/recommend?ship=" + encodeURIComponent(n));
    } catch (err) {
      REC = null;
      toast(err.message);
    }
  });
  safeRender();
};

ACT.redo = async function(btn) {
  if (SEL) {
    await withButtonLock(btn, async function() {
      try {
        REC = await API.get("/api/allocation/recommend?ship=" + encodeURIComponent(SEL));
      } catch (err) {
        toast(err.message);
      }
    });
  }
  safeRender();
};

ACT.approve = async function(btn) {
  var v = function(k) { var e = $("#o_" + k); return e ? e.value : ""; };
  var b = v("berth"), cr = v("crane"), tk = v("truck"), dr = v("driver"), wh = v("wh"), dp = v("disp");

  if (!b || !cr || !tk || !dr) {
    toast("Pick a berth, crane, vehicle and driver first");
    return;
  }

  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/allocation/approve", {
        shipId: SEL,
        berthId: b,
        craneId: cr,
        vehicleId: tk,
        driverName: dr,
        warehouseName: wh,
        dispatchRoute: dp
      });
      SEL = null;
      REC = null;
      toast(res.message || "Allocation approved");
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Approval failed");
    }
  });
};

ACT.quickAlloc = function(shipName) {
  QUICK_ALLOC_TARGET = { shipId: shipName };
  var modal = $("#quick-modal");
  var backdrop = $("#quick-modal-backdrop");
  var desc = $("#qm-desc");
  var details = $("#qm-details");
  if (modal && desc && details) {
    desc.textContent = `Auto-allocate ${shipName} using top-ranked available resources?`;
    details.innerHTML = `Vessel: <b>${esc(shipName)}</b><br>Will automatically pick optimal vacant berth, idle crane, vehicle, driver, and warehouse.`;
    modal.style.display = "block";
    if (backdrop) backdrop.classList.add("open");
  }
};

ACT.confirmQuickAlloc = async function(btn) {
  if (!QUICK_ALLOC_TARGET || !QUICK_ALLOC_TARGET.shipId) return;
  var shipId = QUICK_ALLOC_TARGET.shipId;
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/allocation/quick", { shipId: shipId });
      toast(res.message || "Vessel quick-allocated");
      ACT.closeQuickModal();
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Quick allocation failed");
    }
  });
};

ACT.closeQuickModal = function() {
  QUICK_ALLOC_TARGET = null;
  var modal = $("#quick-modal");
  var backdrop = $("#quick-modal-backdrop");
  if (modal) modal.style.display = "none";
  if (backdrop) backdrop.classList.remove("open");
};

ACT.addShip = async function(btn) {
  var n = val("sn"), c = +val("sc"), e = +val("se"), p = val("sp"), y = val("sy");
  if (!n) { toast("Enter a ship name"); return; }
  if (!(c >= 1 && c <= 40)) { toast("Containers must be between 1 and 40"); return; }

  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/ships", {
        name: n,
        priority: p,
        cargo_type: y,
        container_count: c,
        eta_min: e || 0
      });
      toast(res.message || "Vessel registered");
      ACT.closeDrawers();
      // Clear inputs
      if ($("#sn")) $("#sn").value = "";
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to add ship");
    }
  });
};

ACT.arr = async function(n, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/ships/" + encodeURIComponent(n) + "/arrive");
      toast(res.message || (n + " has arrived"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to mark arrived");
    }
  });
};

ACT.rm = async function(n, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.delete("/api/ships/" + encodeURIComponent(n));
      toast(res.message || (n + " removed"));
      if (SEL === n) { SEL = null; REC = null; }
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to remove ship");
    }
  });
};

ACT.dep = async function(n, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/ships/" + encodeURIComponent(n) + "/depart");
      toast(res.message || (n + " departed"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to depart vessel");
    }
  });
};

ACT.tb = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.patch("/api/berths/" + encodeURIComponent(id) + "/toggle");
      toast(res.message || ("Berth " + id + " updated"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to toggle berth");
    }
  });
};

ACT.adv = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/containers/" + encodeURIComponent(id) + "/advance");
      toast(res.message || (id + " advanced"));
      await refresh();
      board(val("q"));
      safeRender();
    } catch (err) {
      if (err.data && err.data.needsAllocation) {
        ACT.quickAlloc(err.data.shipId);
      } else {
        toast(err.message || "Failed to advance container");
      }
    }
  });
};

ACT.moveGroup = async function(btn) {
  var toStage = btn.dataset.stage;
  var shipName = btn.dataset.ship;
  if (!toStage || !shipName) return;

  var fromStage = Number(toStage) - 1;
  var matching = (D.conts || []).filter(function(c) {
    var sName = c.ship || c.ship_id;
    var stage = c.s !== undefined ? c.s : c.stage;
    return sName === shipName && stage === fromStage;
  });

  if (!matching.length) {
    toast("No containers found to move");
    return;
  }

  var ids = matching.map(function(c) { return c.id; });

  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/containers/move", { ids: ids, toStage: Number(toStage) });
      toast(res.message || `${ids.length} containers moved`);
      await refresh();
      board(val("q"));
      safeRender();
    } catch (err) {
      if (err.data && err.data.needsAllocation) {
        ACT.quickAlloc(err.data.shipId);
      } else {
        toast(err.message || "Failed to move containers");
      }
    }
  });
};

ACT.addC = async function(btn) {
  var s = val("cs");
  if (!s) { toast("Add a ship first"); return; }
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/containers", {
        shipName: s,
        cargoType: val("cc"),
        priority: val("cp")
      });
      toast(res.message || ("Container added to " + s));
      ACT.closeDrawers();
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to add container");
    }
  });
};

ACT.addTruck = async function(btn) {
  var f = Math.min(100, Math.max(0, +val("vf") || 0));
  var h = Math.min(100, Math.max(0, +val("vh") || 0));
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/vehicles", { fuel_pct: f, health_pct: h });
      toast(res.message || "Vehicle added");
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to add vehicle");
    }
  });
};

ACT.addDrv = async function(btn) {
  var n = val("dn");
  if (!n) { toast("Enter the driver name"); return; }
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/drivers", { name: n });
      toast(res.message || (n + " added"));
      if ($("#dn")) $("#dn").value = "";
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to add driver");
    }
  });
};

ACT.rf = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/vehicles/" + encodeURIComponent(id) + "/refuel");
      toast(res.message || (id + " refuelled"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to refuel");
    }
  });
};

ACT.tt = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/vehicles/" + encodeURIComponent(id) + "/toggle-service");
      toast(res.message || (id + " updated"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to toggle vehicle");
    }
  });
};

ACT.tc = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/cranes/" + encodeURIComponent(id) + "/toggle-service");
      toast(res.message || (id + " updated"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to toggle crane");
    }
  });
};

ACT.td = async function(n, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/drivers/" + encodeURIComponent(n) + "/toggle-duty");
      toast(res.message || (n + " updated"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to toggle driver");
    }
  });
};

ACT.addM = async function(btn) {
  var a = val("ma"), t = val("mt"), w = val("mw");
  if (!t || !w) { toast("Enter the task and the time"); return; }
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/maintenance", { asset_id: a, task: t, scheduled_for: w });
      toast(res.message || "Maintenance scheduled");
      if ($("#mt")) $("#mt").value = "";
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to schedule maintenance");
    }
  });
};

ACT.dm = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.delete("/api/maintenance/" + encodeURIComponent(id));
      toast(res.message || "Marked done");
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to update maintenance");
    }
  });
};

ACT.addD = async function(btn) {
  var r = val("dr"), dt = val("dt");
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/dispatches", { route: r, departs_at: dt });
      toast(res.message || "Dispatch planned");
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to plan dispatch");
    }
  });
};

ACT.dd = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      var res = await API.post("/api/dispatches/" + encodeURIComponent(id) + "/depart");
      toast(res.message || (id + " departed"));
      await refresh();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to depart dispatch");
    }
  });
};

ACT.dis = async function(id, btn) {
  await withButtonLock(btn, async function() {
    try {
      await API.delete("/api/alerts/" + encodeURIComponent(id));
      toast("Alert dismissed");
      await refresh();
      drawAlertsDrawer();
      safeRender();
    } catch (err) {
      toast(err.message || "Failed to dismiss alert");
    }
  });
};

ACT.reset = async function() {
  try {
    var res = await API.post("/api/admin/reset");
    SEL = null;
    REC = null;
    SC = { cd: 0, xs: 0 };
    toast(res.message || "Demo data reset");
    await refresh();
    safeRender();
  } catch (err) {
    toast(err.message || "Failed to reset demo data");
  }
};

ACT.switchTab = function(tab) {
  ACTIVE_TAB = tab;
  safeRender();
};

ACT.toggleGroup = function(grpKey) {
  EXPANDED_GROUPS[grpKey] = !EXPANDED_GROUPS[grpKey];
  safeRender();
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
    cs.innerHTML = opt(activeShips.map(function(s) { return [s.name, s.name + " (" + s.status + ")"]; }));
  }
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.openAssistant = function() {
  var d = $("#assistant-drawer");
  var b = $("#drawer-backdrop");
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
  chatDraw();
  if ($("#ci")) $("#ci").focus();
};

ACT.sendAssistant = async function(btn) {
  var ci = $("#ci");
  if (!ci) return;
  var v = ci.value.trim();
  if (!v) return;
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
};

ACT.openAlerts = function() {
  var d = $("#alerts-drawer");
  var b = $("#drawer-backdrop");
  drawAlertsDrawer();
  if (d) d.classList.add("open");
  if (b) b.classList.add("open");
};

ACT.closeDrawers = function() {
  document.querySelectorAll(".drawer").forEach(function(d) { d.classList.remove("open"); });
  var b = $("#drawer-backdrop");
  if (b) b.classList.remove("open");
};

function drawAlertsDrawer() {
  var list = $("#alerts-drawer-list");
  if (!list) return;
  var alerts = D.alerts || [];
  list.innerHTML = alerts.length ? alerts.map(function(a) {
    return `<div class="alert ${esc(a.t || a.level)}" style="margin-bottom:8px">
      <span>${esc(a.m || a.message)}</span>
      <button data-a="dis" data-i="${esc(a.id)}" aria-label="Dismiss">✕</button>
    </div>`;
  }).join("") : '<p class="empty">No active alerts right now.</p>';
}

ACT.togglePop = function(btn) {
  var wrap = btn.closest(".pop-wrap");
  if (!wrap) return;
  var box = wrap.querySelector(".pop-box");
  if (!box) return;
  var isShown = box.classList.contains("show");
  // Close all other popups
  document.querySelectorAll(".pop-box.show").forEach(function(p) { p.classList.remove("show"); });
  if (!isShown) box.classList.add("show");
};

// Global click event dispatcher
document.addEventListener("click", function(e) {
  // Close open popovers if clicked outside
  if (!e.target.closest(".pop-wrap")) {
    document.querySelectorAll(".pop-box.show").forEach(function(p) { p.classList.remove("show"); });
  }

  // Shift+click logo to reset demo data
  if (e.target.closest("#logo-trigger") && e.shiftKey) {
    e.preventDefault();
    if (confirm("Reset PortSync database to initial demo state?")) {
      ACT.reset();
    }
    return;
  }

  var b = e.target.closest("[data-a]");
  if (b && ACT[b.dataset.a]) {
    ACT[b.dataset.a](b.dataset.i, b, e);
  }
});
