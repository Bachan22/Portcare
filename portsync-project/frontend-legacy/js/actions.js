/* ===== Actions wired to PortSync API ===== */
var ACT = {};

ACT.pick = async function(n) {
  SEL = n;
  location.hash = "#allocation";
  try {
    REC = await API.get("/api/allocation/recommend?ship=" + encodeURIComponent(n));
  } catch (err) {
    REC = null;
    toast(err.message);
  }
  render();
};

ACT.redo = async function() {
  if (SEL) {
    try {
      REC = await API.get("/api/allocation/recommend?ship=" + encodeURIComponent(SEL));
    } catch (err) {
      toast(err.message);
    }
  }
  render();
};

ACT.approve = async function() {
  var v = function(k) { var e = $("#o_" + k); return e ? e.value : ""; };
  var b = v("berth"), cr = v("crane"), tk = v("truck"), dr = v("driver"), wh = v("wh"), dp = v("disp");

  if (!b || !cr || !tk || !dr) {
    toast("Pick a berth, crane, vehicle and driver first");
    return;
  }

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
    render();
  } catch (err) {
    toast(err.message || "Approval failed");
  }
};

ACT.addShip = async function() {
  var n = val("sn"), c = +val("sc"), e = +val("se"), p = val("sp"), y = val("sy");
  if (!n) { toast("Enter a ship name"); return; }
  if (!(c >= 1 && c <= 40)) { toast("Containers must be between 1 and 40"); return; }

  try {
    var res = await API.post("/api/ships", {
      name: n,
      priority: p,
      cargo_type: y,
      container_count: c,
      eta_min: e || 0
    });
    toast(res.message || "Ship registered");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to add ship");
  }
};

ACT.arr = async function(n) {
  try {
    var res = await API.post("/api/ships/" + encodeURIComponent(n) + "/arrive");
    toast(res.message || (n + " has arrived"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to mark arrived");
  }
};

ACT.rm = async function(n) {
  try {
    var res = await API.delete("/api/ships/" + encodeURIComponent(n));
    toast(res.message || (n + " removed"));
    if (SEL === n) { SEL = null; REC = null; }
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to remove ship");
  }
};

ACT.dep = async function(n) {
  try {
    var res = await API.post("/api/ships/" + encodeURIComponent(n) + "/depart");
    toast(res.message || (n + " departed"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to depart ship");
  }
};

ACT.tb = async function(id) {
  try {
    var res = await API.patch("/api/berths/" + encodeURIComponent(id) + "/toggle");
    toast(res.message || ("Berth " + id + " updated"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to toggle berth");
  }
};

ACT.adv = async function(id) {
  try {
    var res = await API.post("/api/containers/" + encodeURIComponent(id) + "/advance");
    toast(res.message || (id + " advanced"));
    await refresh();
    board(val("q"));
    render();
  } catch (err) {
    toast(err.message || "Failed to advance container");
  }
};

ACT.addC = async function() {
  var s = val("cs");
  if (!s) { toast("Add a ship first"); return; }
  try {
    var res = await API.post("/api/containers", {
      shipName: s,
      cargoType: val("cc"),
      priority: val("cp")
    });
    toast(res.message || ("Container added to " + s));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to add container");
  }
};

ACT.addTruck = async function() {
  var f = Math.min(100, Math.max(0, +val("vf") || 0));
  var h = Math.min(100, Math.max(0, +val("vh") || 0));
  try {
    var res = await API.post("/api/vehicles", { fuel_pct: f, health_pct: h });
    toast(res.message || "Vehicle added");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to add vehicle");
  }
};

ACT.addDrv = async function() {
  var n = val("dn");
  if (!n) { toast("Enter the driver name"); return; }
  try {
    var res = await API.post("/api/drivers", { name: n });
    toast(res.message || (n + " added"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to add driver");
  }
};

ACT.rf = async function(id) {
  try {
    var res = await API.post("/api/vehicles/" + encodeURIComponent(id) + "/refuel");
    toast(res.message || (id + " refuelled"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to refuel");
  }
};

ACT.tt = async function(id) {
  try {
    var res = await API.post("/api/vehicles/" + encodeURIComponent(id) + "/toggle-service");
    toast(res.message || (id + " updated"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to toggle vehicle");
  }
};

ACT.tc = async function(id) {
  try {
    var res = await API.post("/api/cranes/" + encodeURIComponent(id) + "/toggle-service");
    toast(res.message || (id + " updated"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to toggle crane");
  }
};

ACT.td = async function(n) {
  try {
    var res = await API.post("/api/drivers/" + encodeURIComponent(n) + "/toggle-duty");
    toast(res.message || (n + " updated"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to toggle driver");
  }
};

ACT.addM = async function() {
  var a = val("ma"), t = val("mt"), w = val("mw");
  if (!t || !w) { toast("Enter the task and the time"); return; }
  try {
    var res = await API.post("/api/maintenance", { asset_id: a, task: t, scheduled_for: w });
    toast(res.message || "Maintenance scheduled");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to schedule maintenance");
  }
};

ACT.dm = async function(id) {
  try {
    var res = await API.delete("/api/maintenance/" + encodeURIComponent(id));
    toast(res.message || "Marked done");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to update maintenance");
  }
};

ACT.addD = async function() {
  var r = val("dr"), dt = val("dt"), dn = +val("dn2") || 1;
  try {
    var res = await API.post("/api/dispatches", { route: r, departs_at: dt, container_count: dn });
    toast(res.message || "Dispatch planned");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to plan dispatch");
  }
};

ACT.dd = async function(id) {
  try {
    var res = await API.post("/api/dispatches/" + encodeURIComponent(id) + "/depart");
    toast(res.message || (id + " departed"));
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to depart dispatch");
  }
};

ACT.dis = async function(id) {
  try {
    await API.delete("/api/alerts/" + encodeURIComponent(id));
    toast("Alert dismissed");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to dismiss alert");
  }
};

ACT.reset = async function() {
  try {
    var res = await API.post("/api/admin/reset");
    SEL = null;
    REC = null;
    SC = { cd: 0, xs: 0 };
    toast(res.message || "Demo data reset");
    await refresh();
    render();
  } catch (err) {
    toast(err.message || "Failed to reset demo data");
  }
};

document.addEventListener("click", function(e) {
  var b = e.target.closest("[data-a]");
  if (b && ACT[b.dataset.a]) {
    ACT[b.dataset.a](b.dataset.i);
  }
});
