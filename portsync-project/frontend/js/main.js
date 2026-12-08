/* ===== Main Router, Stage Rail & Real-Time SSE Diffing Engine (v2) ===== */

var sseTimeout = null;
var sseClient = null;
var sseBackoff = 1000;
var maxBackoff = 16000;
var pollInterval = null;
var typingTimer = null;

// Route Aliases map
var ROUTE_ALIASES = {
  home: "home",
  landing: "home",
  overview: "home",
  dashboard: "pulse",
  ships: "arrivals",
  fleet: "equipment",
  drivers: "driver",
  driver: "driver",
  containers: "yard",
  warehouse: "dispatch",
  analytics: "insights",
  login: "login",
  signin: "login",
  "access-denied": "accessDenied",
  accessdenied: "accessDenied",
  // Multi-Role RBAC Dashboards
  admin: "admin",
  super_admin: "superAdmin",
  "super-admin": "superAdmin",
  superadmin: "superAdmin",
  port_manager: "portManager",
  "port-manager": "portManager",
  portmanager: "portManager",
  ship_ops: "shipOps",
  "ship-ops": "shipOps",
  shipops: "shipOps",
  berth_manager: "berthManager",
  "berth-manager": "berthManager",
  berthmaster: "berthManager",
  crane_operator: "craneOperator",
  "crane-operator": "craneOperator",
  craneop: "craneOperator",
  truck_driver: "truckDriver",
  "truck-driver": "truckDriver",
  truckdriver: "truckDriver",
  fleet_manager: "fleetManager",
  "fleet-manager": "fleetManager",
  fleetmgr: "fleetManager",
  warehouse_manager: "warehouseManager",
  "warehouse-manager": "warehouseManager",
  warehousesup: "warehouseManager",
  dispatch_manager: "dispatchManager",
  "dispatch-manager": "dispatchManager",
  dispatchmgr: "dispatchManager",
  maintenance: "maintenance",
  maintenance_engineer: "maintenance",
  mainteng: "maintenance",
  ai_analyst: "aiAnalyst",
  "ai-analyst": "aiAnalyst",
  aianalyst: "aiAnalyst"
};

function enforceRouteAccess(r) {
  if (r === "admin" || r === "superAdmin") {
    if (!window.AUTH_TOKEN || !window.AUTH_USER) {
      window.POST_LOGIN_REDIRECT = "#admin";
      if ((location.hash || "").toLowerCase() !== "#login") {
        location.hash = "#login";
      }
      return "login";
    }
    var userRole = window.AUTH_USER.role;
    if (userRole !== "admin" && userRole !== "super_admin") {
      if ((location.hash || "").toLowerCase() !== "#access-denied") {
        location.hash = "#access-denied";
      }
      return "accessDenied";
    }
  }
  return r;
}

function getActiveRoute() {
  var raw = (location.hash || "#home").slice(1).toLowerCase();
  var r = ROUTE_ALIASES[raw] || raw;
  if (!V[r]) r = "pulse";
  return r;
}

function safeRender() {
  render();
}

// Stage Rail Pipeline Renderer
function renderStageRail(activeRoute) {
  var rail = $("#stage-rail");
  if (!rail) return;

  rail.innerHTML = STAGES.map(function(s) {
    var isCurrent = s.id === activeRoute;

    return `<a href="#${s.id}" class="stage-tab ${isCurrent ? 'on' : ''}" title="${esc(s.label)}">
      <span class="stage-dot"></span>
      <span class="stage-label">${esc(s.label)}</span>
    </a>`;
  }).join("");
}

// DOM Morphing / Diffing Engine
function getNodeKey(node) {
  if (!node || node.nodeType !== 1) return null;
  return node.getAttribute("data-key") ||
         node.getAttribute("data-berth") ||
         node.getAttribute("data-id") ||
         node.getAttribute("data-ship") ||
         node.getAttribute("data-group") ||
         (node.id ? "#" + node.id : null);
}

function morphDOM(targetParent, newHtml) {
  var template = document.createElement("template");
  template.innerHTML = newHtml;
  var newRoot = template.content;

  // Active element focus preservation
  var active = document.activeElement;
  var activeSelector = null;
  var activeSelStart = null;
  var activeSelEnd = null;
  if (active && targetParent.contains(active)) {
    if (active.id) activeSelector = "#" + active.id;
    if ("selectionStart" in active) {
      activeSelStart = active.selectionStart;
      activeSelEnd = active.selectionEnd;
    }
  }

  // Scroll preservation
  var scrollMap = new Map();
  targetParent.querySelectorAll("*").forEach(function(el) {
    if (el.id && (el.scrollTop > 0 || el.scrollLeft > 0)) {
      scrollMap.set(el.id, { top: el.scrollTop, left: el.scrollLeft });
    }
  });

  reconcileChildren(targetParent, newRoot);

  // Restore scroll
  scrollMap.forEach(function(pos, id) {
    var el = targetParent.querySelector("#" + id);
    if (el) {
      el.scrollTop = pos.top;
      el.scrollLeft = pos.left;
    }
  });

  // Restore focus
  if (activeSelector) {
    var elToFocus = targetParent.querySelector(activeSelector);
    if (elToFocus) {
      elToFocus.focus();
      if (activeSelStart !== null && "setSelectionRange" in elToFocus) {
        try { elToFocus.setSelectionRange(activeSelStart, activeSelEnd); } catch(e) {}
      }
    }
  }
}

function reconcileChildren(targetParent, sourceParent) {
  var targetNodes = Array.from(targetParent.childNodes);
  var sourceNodes = Array.from(sourceParent.childNodes);

  var targetKeyMap = new Map();
  var unkeyedTargets = [];
  targetNodes.forEach(function(n) {
    var k = getNodeKey(n);
    if (k) targetKeyMap.set(k, n);
    else unkeyedTargets.push(n);
  });

  var unkeyedIdx = 0;
  var currentTargetIndex = 0;

  sourceNodes.forEach(function(srcNode) {
    var k = getNodeKey(srcNode);
    var matchedTarget = null;
    if (k && targetKeyMap.has(k)) {
      matchedTarget = targetKeyMap.get(k);
      targetKeyMap.delete(k);
    } else if (!k && unkeyedIdx < unkeyedTargets.length) {
      matchedTarget = unkeyedTargets[unkeyedIdx++];
    }

    if (matchedTarget) {
      patchNode(matchedTarget, srcNode);
      var curAtIdx = targetParent.childNodes[currentTargetIndex];
      if (curAtIdx !== matchedTarget) {
        targetParent.insertBefore(matchedTarget, curAtIdx || null);
      }
      currentTargetIndex++;
    } else {
      var clone = srcNode.cloneNode(true);
      var curAtIdx = targetParent.childNodes[currentTargetIndex];
      targetParent.insertBefore(clone, curAtIdx || null);
      currentTargetIndex++;
    }
  });

  targetKeyMap.forEach(function(n) {
    if (n.parentNode === targetParent) targetParent.removeChild(n);
  });
  while (unkeyedIdx < unkeyedTargets.length) {
    var rem = unkeyedTargets[unkeyedIdx++];
    if (rem.parentNode === targetParent) targetParent.removeChild(rem);
  }
}

function patchNode(target, source) {
  if (target.nodeType !== source.nodeType) {
    target.replaceWith(source.cloneNode(true));
    return;
  }
  if (target.nodeType === 3 || target.nodeType === 8) {
    if (target.textContent !== source.textContent) {
      target.textContent = source.textContent;
    }
    return;
  }
  if (target.nodeType === 1) {
    if (target.tagName !== source.tagName) {
      target.replaceWith(source.cloneNode(true));
      return;
    }

    var srcAttrs = source.attributes;
    var tgtAttrs = target.attributes;
    for (var i = 0; i < srcAttrs.length; i++) {
      var attr = srcAttrs[i];
      if (target.getAttribute(attr.name) !== attr.value) {
        target.setAttribute(attr.name, attr.value);
      }
    }
    for (var i = tgtAttrs.length - 1; i >= 0; i--) {
      var attrName = tgtAttrs[i].name;
      if (!source.hasAttribute(attrName)) {
        target.removeAttribute(attrName);
      }
    }

    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") {
      if (document.activeElement !== target) {
        if (target.value !== source.value) target.value = source.value;
      }
      if (target.type === "checkbox" || target.type === "radio") {
        target.checked = source.checked;
      }
    } else if (target.tagName === "SELECT") {
      if (document.activeElement === target) {
        // Active selection preserved
      } else if (target.id && ["ab", "ac", "at", "ad", "aw", "ar"].indexOf(target.id) !== -1 && target.value) {
        var optExists = Array.from(source.options || []).some(function(o) { return o.value === target.value; });
        if (optExists) {
          target.value = target.value;
        } else {
          target.value = source.value;
        }
      } else {
        target.value = source.value;
      }
    }

    if (target.id === "landing-twin-canvas" && target.querySelector("canvas")) {
      // Preserve mounted interactive 3D WebGL canvas across live DOM morphs
      return;
    }
    if (target.id === "landing-hero-video") {
      // Preserve active HTML5 hero video playback across live DOM morphs
      return;
    }

    reconcileChildren(target, source);
  }
}

// Real-Time Cross-Tab Synchronization Hub
var syncChannel = null;
if (typeof BroadcastChannel !== "undefined") {
  try {
    syncChannel = new BroadcastChannel("portsync_realtime_sync");
    syncChannel.onmessage = function(ev) {
      if (ev.data && ev.data.type === "DATA_CHANGED") {
        clearTimeout(sseTimeout);
        sseTimeout = setTimeout(async function() {
          await refresh();
          applyLiveUpdate();
        }, 30);
      }
    };
  } catch(e) {
    console.warn("BroadcastChannel initialization skipped:", e);
  }
}

function broadcastLocalSync(event) {
  if (syncChannel) {
    try {
      syncChannel.postMessage({ type: "DATA_CHANGED", event: event, timestamp: Date.now() });
    } catch(e) {}
  }
}

// Indicator status
function setLiveIndicator(isLive) {
  var pill = $("#sse-pill");
  var dot = $("#live-dot");
  var txt = $("#sse-text");
  if (!pill || !dot || !txt) return;

  if (isLive) {
    pill.className = "live-pill";
    dot.className = "live-pulse-dot";
    txt.textContent = "Live";
  } else {
    pill.className = "live-pill reconnecting";
    dot.className = "live-pulse-dot reconnecting";
    txt.textContent = "Reconnecting";
  }
}

// SSE Connection & Auto-reconnect with Heartbeat & Instant Sync
var lastServerPing = Date.now();
window.TWIN_LAST_SYNC_MS = Date.now();
window.TWIN_SYNCING = false;
var PENDING_TWIN_EVENTS = [];
var MISSED_TWIN_EVENTS = 0;
var PENDING_TWIN_RECONCILE = false;
var twinSyncTimer = null;
var twinMountToken = 0;

function updateTwinLiveSyncBadge() {
  if (window.PORT_TWIN && window.PORT_TWIN.scenario && window.PORT_TWIN.scenario.isSimulationMode) return;
  var badge = document.getElementById("twin-live-sync-badge");
  if (!badge) return;
  if (window.TWIN_SYNCING) {
    badge.className = "badge-tag live";
    badge.textContent = "Syncing...";
    return;
  }
  if (typeof getLiveSyncStatus !== "function") return;
  var st = getLiveSyncStatus(window.TWIN_LAST_SYNC_MS || 0, Date.now());
  badge.className = st.cls;
  badge.textContent = st.label;
}

function updateTwinHeaderChips(snap) {
  if (window.PORT_TWIN && window.PORT_TWIN.scenario && window.PORT_TWIN.scenario.isSimulationMode) return;
  if (!snap || typeof getTwinViewModel !== "function") return;
  var liveCranes = (window.PORT_TWIN && window.PORT_TWIN.cranes && window.PORT_TWIN.cranes.getLiveStatusMap)
    ? window.PORT_TWIN.cranes.getLiveStatusMap()
    : null;
  var vm = getTwinViewModel(snap, liveCranes);
  var elDocked = document.getElementById("twin-chip-docked");
  var elBerths = document.getElementById("twin-chip-berths");
  var elCranes = document.getElementById("twin-chip-cranes");
  var elTrucks = document.getElementById("twin-chip-trucks");
  var elConts = document.getElementById("twin-chip-containers");
  if (elDocked) elDocked.innerHTML = "<b>" + vm.docked + "</b> docked · <b>" + vm.waiting + "</b> waiting";
  if (elBerths) elBerths.innerHTML = "<b>" + vm.berthsUsed + "/" + vm.berthsTotal + "</b> berths";
  if (elCranes) elCranes.innerHTML = "<b>" + vm.cranesActive + "/" + vm.cranesTotal + "</b> cranes";
  if (elTrucks) elTrucks.innerHTML = "<b>" + vm.trucksIdle + "</b> trucks idle";
  if (elConts) elConts.innerHTML = "<b>" + vm.containers + "</b> containers";
}

function startTwinSyncTimer() {
  if (twinSyncTimer) return;
  updateTwinLiveSyncBadge();
  twinSyncTimer = setInterval(updateTwinLiveSyncBadge, 1000);
}

function stopTwinSyncTimer() {
  if (twinSyncTimer) {
    clearInterval(twinSyncTimer);
    twinSyncTimer = null;
  }
}
function setupSSE() {
  if (!window.EventSource) {
    setLiveIndicator(false);
    startPollingFallback();
    return;
  }

  if (sseClient) {
    try { sseClient.close(); } catch(e) {}
    sseClient = null;
  }

  try {
    sseClient = new EventSource("/api/events");

    sseClient.onopen = function() {
      setLiveIndicator(true);
      sseBackoff = 1000;
      stopPollingFallback();
      window.TWIN_LAST_SYNC_MS = Date.now();
      updateTwinLiveSyncBadge();
      // Synchronize immediately upon connection/reconnection
      if (getActiveRoute() === "twin" && window.PORT_TWIN) {
        fetch('/api/twin')
          .then(function(res) { return res.ok ? res.json() : null; })
          .then(function(snap) {
            if (!snap) return;
            window.TWIN_LAST_SYNC_MS = Date.now();
            updateTwinHeaderChips(snap);
            updateTwinLiveSyncBadge();
            if (window.PORT_TWIN && window.PORT_TWIN.reconcileSnapshot) {
              window.PORT_TWIN.reconcileSnapshot(snap);
            } else if (window.PORT_TWIN) {
              window.PORT_TWIN.handleLiveEvent(null, snap);
            }
          })
          .catch(function(){});
      }
      refresh().then(applyLiveUpdate).catch(function(){});
    };

    sseClient.addEventListener("ping", function() {
      lastServerPing = Date.now();
      window.TWIN_LAST_SYNC_MS = Date.now();
      setLiveIndicator(true);
      updateTwinLiveSyncBadge();
    });

    sseClient.onmessage = function(e) {
      lastServerPing = Date.now();
      window.TWIN_LAST_SYNC_MS = Date.now();
      updateTwinLiveSyncBadge();
      try {
        var evData = JSON.parse(e.data);
        broadcastLocalSync(evData);
        if (evData && evData.type) {
          if (getActiveRoute() === "twin" && window.PORT_TWIN && window.PORT_TWIN.isReady) {
            PENDING_TWIN_EVENTS.push(evData);
            if (PENDING_TWIN_EVENTS.length > 50) {
              PENDING_TWIN_EVENTS.length = 0;
              PENDING_TWIN_RECONCILE = true;
            }
          } else {
            MISSED_TWIN_EVENTS++;
          }
        }
      } catch(parseErr) {}

      clearTimeout(sseTimeout);
      sseTimeout = setTimeout(async function() {
        await refresh();
        applyLiveUpdate();
        if (evData && evData.type === "CONTAINERS_CLAIMED" && Array.isArray(evData.ids) && evData.ids.length > 0) {
          var myUsername = window.AUTH_USER && window.AUTH_USER.username;
          var myDriver = (window.AUTH_USER && window.AUTH_USER.role === "truck_driver")
            ? window.AUTH_USER.full_name
            : window.ACTIVE_DRIVER_NAME;
          var claimedByOther = (evData.claimedByUsername && myUsername)
            ? evData.claimedByUsername !== myUsername
            : (!myDriver || String(evData.claimedBy || "").toLowerCase() !== String(myDriver).toLowerCase());
          var curRoute = getActiveRoute();
          if (claimedByOther && (curRoute === "driver" || curRoute === "truckDriver")) {
            toast("Notice: " + (evData.claimedBy || "Another driver") + " claimed " + evData.ids.join(", ") + " (removed from queue).");
          }
        }
      }, 50);
    };

    sseClient.onerror = function() {
      setLiveIndicator(false);
      startPollingFallback();
      try { sseClient.close(); } catch(e) {}
      sseClient = null;

      setTimeout(function() {
        sseBackoff = Math.min(sseBackoff * 2, maxBackoff);
        setupSSE();
      }, sseBackoff);
    };
  } catch (err) {
    setLiveIndicator(false);
    startPollingFallback();
  }
}

// Online & Visibility Listeners for Instant Reconnection Sync
window.addEventListener("online", function() {
  setupSSE();
  refresh().then(applyLiveUpdate).catch(function(){});
});

document.addEventListener("visibilitychange", function() {
  if (document.visibilityState === "visible") {
    if (Date.now() - lastServerPing > 25000) {
      setupSSE();
    }
    refresh().then(applyLiveUpdate).catch(function(){});
  }
});

function startPollingFallback() {
  if (pollInterval) return;
  pollInterval = setInterval(async function() {
    try {
      await refresh();
      applyLiveUpdate();
    } catch(e) {}
  }, 5000);
}

function stopPollingFallback() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

// Dynamic script loader for lazy loading Three.js
function loadScript(src) {
  return new Promise(function(resolve, reject) {
    if (document.querySelector('script[src="' + src + '"]')) {
      resolve();
      return;
    }
    var s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

var threeLoadingPromise = null;
function ensureThreeLoaded() {
  if (window.THREE && window.THREE.OrbitControls && window.THREE.GLTFLoader) return Promise.resolve();
  if (threeLoadingPromise) return threeLoadingPromise;

  threeLoadingPromise = loadScript('vendor/three.min.js').then(function() {
    return loadScript('vendor/OrbitControls.js');
  }).then(function() {
    return loadScript('vendor/GLTFLoader.js');
  });
  return threeLoadingPromise;
}

// Apply Live Updates via Keyed Morphing
async function applyLiveUpdate() {
  if (IS_TYPING || IS_DRAGGING) {
    PENDING_DIFF = true;
    return;
  }

  var r = enforceRouteAccess(getActiveRoute());
  renderStageRail(r);

  // Live refresh open alerts drawer
  var alertsDrawer = $("#alerts-drawer");
  if (alertsDrawer && alertsDrawer.classList.contains("open")) {
    drawAlertsDrawer();
  }

  // Live refresh open command palette search results
  if (window.CMD_PALETTE_OPEN) {
    var pInput = $("#cmd-palette-input");
    renderPaletteResults(pInput ? pInput.value : "");
  }

  if (r === "twin") {
    if (window.PORT_TWIN) {
      var shouldReconcile = PENDING_TWIN_RECONCILE;
      PENDING_TWIN_RECONCILE = false;
      var evBatch = shouldReconcile ? [] : PENDING_TWIN_EVENTS.splice(0, PENDING_TWIN_EVENTS.length);
      fetch('/api/twin')
        .then(function(res) { return res.ok ? res.json() : null; })
        .then(function(snap) {
          if (!snap) return;
          window.TWIN_LAST_SYNC_MS = Date.now();
          window.TWIN_SYNCING = false;
          updateTwinHeaderChips(snap);
          updateTwinLiveSyncBadge();
          if (window.PORT_TWIN) {
            if (shouldReconcile && window.PORT_TWIN.reconcileSnapshot) {
              window.PORT_TWIN.reconcileSnapshot(snap);
            } else {
              window.PORT_TWIN.handleLiveEvent(evBatch.length ? evBatch : null, snap);
            }
          }
        })
        .catch(function() {});
      return;
    }
    if (typeof TW !== "undefined" && TW && TW.apply) TW.apply();
    return;
  }

  if (r === "home" && window.PORT_TWIN && document.getElementById("landing-twin-canvas")) {
    fetch('/api/twin')
      .then(function(res) { return res.ok ? res.json() : null; })
      .then(function(snap) {
        if (!snap || getActiveRoute() !== "home" || !window.PORT_TWIN) return;
        window.TWIN_LAST_SYNC_MS = Date.now();
        if (window.PORT_TWIN.reconcileSnapshot) {
          window.PORT_TWIN.reconcileSnapshot(snap);
        }
      })
      .catch(function() {});
  }

  try {
    var viewEl = $("#view");
    if (viewEl && V[r]) {
      var newHtml = V[r]();
      morphDOM(viewEl, newHtml);
      validateActionBindings(viewEl);
    }
    if (r === "yard") {
      board(val("q"));
    } else if (r === "driver") {
      if (typeof window.syncDriverQueueSelectionUI === "function") {
        window.syncDriverQueueSelectionUI();
      }
    } else if (r === "home") {
      ensureLandingHeroVideo();
      document.querySelectorAll(".reveal-on-scroll").forEach(function(el) {
        el.classList.add("is-visible");
      });
    }
  } catch (err) {
    console.error("Live morph error on " + r + ":", err);
  }
}

var landingScrollObserver = null;
var landingTwinObserver = null;
var landingCountedUp = false;

function runMetricCountUp(container) {
  if (!container || landingCountedUp) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    landingCountedUp = true;
    return;
  }
  landingCountedUp = true;
  container.querySelectorAll("[data-count-target]").forEach(function(el) {
    var raw = el.getAttribute("data-count-target");
    var suffix = el.getAttribute("data-count-suffix") || "";
    var target = parseFloat(raw);
    if (!isFinite(target) || target <= 0) return;
    var isInt = raw.indexOf(".") === -1;
    var start = performance.now();
    var dur = 650;
    function step(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var cur = target * eased;
      el.textContent = (isInt ? Math.round(cur) : cur.toFixed(1)) + suffix;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = raw + suffix;
    }
    requestAnimationFrame(step);
  });
}

function ensureLandingHeroVideo() {
  var vid = document.getElementById("landing-hero-video");
  if (!vid) return;
  vid.muted = true;
  vid.playsInline = true;
  if (vid.paused && typeof vid.play === "function") {
    var p = vid.play();
    if (p && typeof p.catch === "function") p.catch(function() {});
  }
}

function setupLandingEnhancements(myTwinToken) {
  ensureLandingHeroVideo();
  if (landingScrollObserver) { landingScrollObserver.disconnect(); landingScrollObserver = null; }
  if (landingTwinObserver) { landingTwinObserver.disconnect(); landingTwinObserver = null; }

  var viewEl = $("#view");
  if (!viewEl) return;

  var reveals = viewEl.querySelectorAll(".reveal-on-scroll");
  var metricsGrid = viewEl.querySelector(".landing-metrics-grid");
  var twinBox = document.getElementById("landing-twin-canvas");

  if (typeof IntersectionObserver === "undefined") {
    reveals.forEach(function(el) { el.classList.add("is-visible"); });
    if (metricsGrid) runMetricCountUp(metricsGrid);
  } else {
    landingScrollObserver = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          if (entry.target.id === "landing-telemetry-section" && metricsGrid) {
            runMetricCountUp(metricsGrid);
          }
          landingScrollObserver.unobserve(entry.target);
        }
      });
    }, { root: viewEl, threshold: 0.08, rootMargin: "0px 0px -30px 0px" });

    reveals.forEach(function(el) { landingScrollObserver.observe(el); });
  }

  if (twinBox) {
    var mountLandingTwin = function() {
      if (myTwinToken !== twinMountToken || getActiveRoute() !== "home") return;
      if (twinBox.querySelector("canvas")) return;
      ensureThreeLoaded().then(async function() {
        if (myTwinToken !== twinMountToken || getActiveRoute() !== "home") return;
        try {
          const { startDigitalTwin } = await import('./twin/index.js');
          if (myTwinToken !== twinMountToken || getActiveRoute() !== "home") return;
          startDigitalTwin(twinBox);
        } catch (err) {
          console.warn("Landing 3D Twin preview unavailable:", err);
        }
      }).catch(function() {});
    };

    if (typeof IntersectionObserver === "undefined") {
      mountLandingTwin();
    } else {
      landingTwinObserver = new IntersectionObserver(function(entries) {
        entries.forEach(function(entry) {
          if (entry.isIntersecting) {
            mountLandingTwin();
            landingTwinObserver.unobserve(entry.target);
          }
        });
      }, { root: viewEl, rootMargin: "220px 0px" });
      landingTwinObserver.observe(twinBox);
    }
  }
}

function validateActionBindings(root) {
  if (typeof ACT === "undefined") return;
  var scope = root || document;
  scope.querySelectorAll("[data-a]").forEach(function(el) {
    var name = el.getAttribute("data-a");
    if (name && typeof ACT[name] !== "function") {
      console.warn("[PortSync] Missing ACT handler for data-a=\"" + name + "\"", el);
    }
  });
}

// Main Render Function with Safe Boundary
function render() {
  var r = enforceRouteAccess(getActiveRoute());
  var shell = document.querySelector(".app-shell");
  if (shell) shell.classList.toggle("route-home", r === "home");
  renderStageRail(r);

  // Live refresh open alerts drawer
  var alertsDrawer = $("#alerts-drawer");
  if (alertsDrawer && alertsDrawer.classList.contains("open")) {
    drawAlertsDrawer();
  }

  // Live refresh open command palette search results
  if (window.CMD_PALETTE_OPEN) {
    var pInput = $("#cmd-palette-input");
    renderPaletteResults(pInput ? pInput.value : "");
  }

  var myTwinToken = ++twinMountToken;
  if (r !== "twin") {
    stopTwinSyncTimer();
    window.TWIN_SYNCING = false;
    if (window.PORT_TWIN) {
      window.PORT_TWIN.dispose();
      window.PORT_TWIN = null;
    }
    if (typeof twStop === "function") {
      twStop();
    }
  } else {
    // Discard unmounted backlog; fresh snapshot will reconcile directly
    PENDING_TWIN_EVENTS.length = 0;
    MISSED_TWIN_EVENTS = 0;
    PENDING_TWIN_RECONCILE = false;
    window.TWIN_SYNCING = true;
    if (window.PORT_TWIN) {
      window.PORT_TWIN.dispose();
      window.PORT_TWIN = null;
    }
    startTwinSyncTimer();
  }

  var viewEl = $("#view");
  if (!viewEl) return;

  try {
    viewEl.innerHTML = V[r]();
    validateActionBindings(viewEl);
  } catch (err) {
    console.error("View rendering error on " + r + ":", err);
    viewEl.innerHTML = `
      <div class="panel-dark" style="margin:40px auto;max-width:520px;text-align:center;padding:32px">
        <h3 style="color:var(--status-danger);margin-bottom:8px">Unable to render view</h3>
        <p style="color:var(--text-dark-sec);font-size:13px;margin-bottom:16px">${esc(err.message || 'An unexpected rendering error occurred.')}</p>
        <button class="btn btn-primary" onclick="render()">Retry View</button>
      </div>
    `;
    return;
  }

  if (r === "home") {
    landingCountedUp = false;
    setupLandingEnhancements(myTwinToken);
  } else if (r === "driver") {
    if (typeof window.syncDriverQueueSelectionUI === "function") {
      window.syncDriverQueueSelectionUI();
    }
  } else if (r === "yard") {
    board(val("q"));
  } else if (r === "twin") {
    var isLegacy = window.location.search.indexOf('twin=legacy') !== -1;
    var twEl = $("#tw");
    if (twEl) {
      ensureThreeLoaded().then(async function() {
        if (myTwinToken !== twinMountToken || getActiveRoute() !== "twin") return;
        if (isLegacy) {
          if (typeof twStart === "function") {
            twStart();
          } else {
            await loadScript("js/twin-legacy.js");
            if (myTwinToken !== twinMountToken || getActiveRoute() !== "twin") return;
            if (typeof twStart === "function") twStart();
          }
          if (typeof scen === "function") scen();
        } else {
          try {
            const { startDigitalTwin } = await import('./twin/index.js');
            if (myTwinToken !== twinMountToken || getActiveRoute() !== "twin") return;
            startDigitalTwin(twEl);
          } catch (twinErr) {
            console.error("Modern Digital Twin load error:", twinErr);
            twEl.innerHTML = '<div class="panel-dark" style="margin:20px;padding:24px;text-align:center"><h3 style="color:#ff4d4f">3D Twin Load Error</h3><p>' + esc(twinErr.message) + '</p><button class="btn btn-primary" onclick="render()">Retry</button></div>';
          }
        }
      }).catch(function(err) {
        console.error("Three.js vendor load failed:", err);
        if (twEl) {
          twEl.innerHTML = '<div class="panel-dark" style="margin:20px;padding:24px;text-align:center"><h3 style="color:#ff4d4f">Engine Load Failed</h3><p>' + esc(err.message) + '</p><button class="btn btn-primary" onclick="render()">Retry</button></div>';
        }
      });
    }
  }
}

window.onhashchange = function() {
  var mobileMenu = document.getElementById("cmd-actions-menu");
  if (mobileMenu) mobileMenu.classList.remove("mobile-open");
  var cmdBar = document.getElementById("cmd-bar");
  if (cmdBar) cmdBar.classList.remove("mobile-nav-open");
  var opsDd = document.getElementById("landing-ops-dropdown");
  if (opsDd) opsDd.classList.remove("open");
  var toggleBtn = document.getElementById("mobile-nav-toggle");
  if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
  var shell = document.querySelector(".app-shell");
  if (shell) shell.classList.toggle("route-home", getActiveRoute() === "home");
  render();
  var viewEl = $("#view");
  if (viewEl) viewEl.scrollTop = 0;
  window.scrollTo(0, 0);
};

// Clock and Berth Dwell Node Ticking
var tick = function() {
  var clk = $("#clk");
  if (clk) clk.textContent = new Date().toTimeString().slice(0, 8);

  document.querySelectorAll(".dwell-node").forEach(function(el) {
    var berthId = el.getAttribute("data-berth");
    if (!berthId) return;
    var b = (D.berths || []).find(function(item) { return item.id === berthId; });
    if (!b || b.status !== "Occupied") return;

    b.dwell_seconds = (parseInt(b.dwell_seconds, 10) || 0) + 1;
    el.textContent = formatDwell(b.dwell_seconds);
  });
};

// Activity & Keyboard Events
document.addEventListener("focusin", function(e) {
  if (e.target.matches("input, textarea, select")) IS_TYPING = true;
});

document.addEventListener("focusout", function(e) {
  if (e.target.matches("input, textarea, select")) {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(function() {
      IS_TYPING = false;
      if (PENDING_DIFF) {
        PENDING_DIFF = false;
        applyLiveUpdate();
      }
    }, 300);
  }
});

document.addEventListener("input", function(e) {
  if (e.target.matches("input, textarea, select")) {
    IS_TYPING = true;
    clearTimeout(typingTimer);
    typingTimer = setTimeout(function() {
      IS_TYPING = false;
      if (PENDING_DIFF) {
        PENDING_DIFF = false;
        applyLiveUpdate();
      }
    }, 800);
  }
});

// Command Palette Keyboard Navigation (Ctrl+K)
document.addEventListener("keydown", function(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    ACT.openPalette();
    return;
  }

  if (e.key === "Escape") {
    ACT.closeModals();
    ACT.closeDrawers();
    ACT.closeTour();
    var ddEsc = document.getElementById("landing-ops-dropdown");
    if (ddEsc) ddEsc.classList.remove("open");
    return;
  }

  if (CMD_PALETTE_OPEN) {
    var items = document.querySelectorAll(".cmd-item");
    if (!items.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      CMD_SELECTED_IDX = (CMD_SELECTED_IDX + 1) % items.length;
      items.forEach(function(el, i) { el.classList.toggle("selected", i === CMD_SELECTED_IDX); });
      items[CMD_SELECTED_IDX].scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      CMD_SELECTED_IDX = (CMD_SELECTED_IDX - 1 + items.length) % items.length;
      items.forEach(function(el, i) { el.classList.toggle("selected", i === CMD_SELECTED_IDX); });
      items[CMD_SELECTED_IDX].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (CMD_RESULTS[CMD_SELECTED_IDX] && CMD_RESULTS[CMD_SELECTED_IDX].action) {
        CMD_RESULTS[CMD_SELECTED_IDX].action();
      }
    }
  }

  if (e.target && e.target.id === "ci" && e.key === "Enter") {
    e.preventDefault();
    if (ACT.sendAssistant) ACT.sendAssistant();
  }

  if (e.target && (e.target.id === "login-user" || e.target.id === "login-pass") && e.key === "Enter") {
    e.preventDefault();
    if (ACT.loginSubmit) ACT.loginSubmit();
  }
});

document.addEventListener("pointerup", function() {
  if (IS_DRAGGING) {
    IS_DRAGGING = false;
    if (PENDING_DIFF) {
      PENDING_DIFF = false;
      applyLiveUpdate();
    }
  }
});

// Command palette input filtering
document.addEventListener("input", function(e) {
  if (e.target && e.target.id === "cmd-palette-input") {
    renderPaletteResults(e.target.value);
  }
});

// Command item click & outside dropdown close
document.addEventListener("click", function(e) {
  var opsDd = document.getElementById("landing-ops-dropdown");
  if (opsDd && opsDd.classList.contains("open") && !e.target.closest("#landing-ops-dropdown")) {
    opsDd.classList.remove("open");
  }
  var item = e.target.closest(".cmd-item");
  if (item) {
    var idx = parseInt(item.getAttribute("data-idx"), 10);
    if (CMD_RESULTS[idx] && CMD_RESULTS[idx].action) {
      CMD_RESULTS[idx].action();
    }
  }
});

// Global lightweight debug log for uncaught errors & unhandled rejections (never hides real errors)
window.PORTSYNC_DEBUG_LOGS = window.PORTSYNC_DEBUG_LOGS || [];
window.addEventListener("error", function(ev) {
  window.PORTSYNC_DEBUG_LOGS.push({ type: "error", message: ev.message || "Error", time: Date.now() });
  if (window.PORTSYNC_DEBUG_LOGS.length > 50) window.PORTSYNC_DEBUG_LOGS.shift();
});
window.addEventListener("unhandledrejection", function(ev) {
  var msg = (ev.reason && ev.reason.message) ? ev.reason.message : String(ev.reason || "Unhandled rejection");
  window.PORTSYNC_DEBUG_LOGS.push({ type: "unhandledrejection", message: msg, time: Date.now() });
  if (window.PORTSYNC_DEBUG_LOGS.length > 50) window.PORTSYNC_DEBUG_LOGS.shift();
});

// Initial Bootstrap
(async function init() {
  await refresh();
  render();
  validateActionBindings(document);
  setupSSE();
  tick();
  setInterval(tick, 1000);
})();
