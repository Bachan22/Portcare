/* ===== Main Router, Stage Rail & Real-Time SSE Diffing Engine (v2) ===== */

var sseTimeout = null;
var sseClient = null;
var sseBackoff = 1000;
var maxBackoff = 16000;
var pollInterval = null;
var typingTimer = null;

// Route Aliases map
var ROUTE_ALIASES = {
  dashboard: "pulse",
  ships: "arrivals",
  fleet: "equipment",
  containers: "yard",
  warehouse: "dispatch",
  analytics: "insights"
};

function getActiveRoute() {
  var raw = (location.hash || "#pulse").slice(1).toLowerCase();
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

  var waitingCount = waiting().length;
  var cranes = D.cranes || [];
  var conts = D.conts || [];
  var disp = (D.disp || []).filter(function(d) { return d.status === "Scheduled"; });

  var stageCounts = {
    pulse: (D.actions || []).length,
    arrivals: (D.ships || []).filter(function(s) { return s.status !== "Departed"; }).length,
    allocation: waitingCount,
    equipment: (D.vehicles || []).length + cranes.length,
    yard: conts.length,
    dispatch: disp.length,
    twin: "3D",
    insights: "-46%"
  };

  rail.innerHTML = STAGES.map(function(s) {
    var isCurrent = s.id === activeRoute;
    var countVal = stageCounts[s.id] !== undefined ? stageCounts[s.id] : "";
    var hasBottleneck = s.id === "allocation" && waitingCount >= 2;

    return `<a href="#${s.id}" class="stage-tab ${isCurrent ? 'on' : ''} ${hasBottleneck ? 'has-bottleneck' : ''}">
      <span class="stage-dot"></span>
      <span>${esc(s.label)}</span>
      ${countVal !== "" ? `<span class="stage-count">${countVal}</span>` : ""}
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
      if (document.activeElement !== target) {
        target.value = source.value;
      }
    }

    reconcileChildren(target, source);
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

// SSE Connection & Auto-reconnect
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
    };

    sseClient.onmessage = function(e) {
      clearTimeout(sseTimeout);
      sseTimeout = setTimeout(async function() {
        await refresh();
        applyLiveUpdate();
      }, 80);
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

  var r = getActiveRoute();
  renderStageRail(r);

  if (r === "twin") {
    if (window.PORT_TWIN) {
      fetch('/api/twin')
        .then(function(res) { return res.json(); })
        .then(function(snap) {
          if (window.PORT_TWIN) window.PORT_TWIN.handleLiveEvent(null, snap);
        })
        .catch(function() {});
      return;
    }
    if (typeof TW !== "undefined" && TW && TW.apply) TW.apply();
    return;
  }

  try {
    var viewEl = $("#view");
    if (viewEl && V[r]) {
      var newHtml = V[r]();
      morphDOM(viewEl, newHtml);
    }
    if (r === "yard") {
      board(val("q"));
    }
  } catch (err) {
    console.error("Live morph error on " + r + ":", err);
  }
}

// Main Render Function with Safe Boundary
function render() {
  var r = getActiveRoute();
  renderStageRail(r);

  if (r !== "twin") {
    if (window.PORT_TWIN) {
      window.PORT_TWIN.dispose();
      window.PORT_TWIN = null;
    }
    if (typeof twStop === "function") {
      twStop();
    }
  }

  var viewEl = $("#view");
  if (!viewEl) return;

  try {
    viewEl.innerHTML = V[r]();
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

  if (r === "yard") {
    board(val("q"));
  } else if (r === "twin") {
    var isLegacy = window.location.search.indexOf('twin=legacy') !== -1;
    var twEl = $("#tw");
    if (twEl) {
      ensureThreeLoaded().then(async function() {
        if (getActiveRoute() !== "twin") return;
        if (isLegacy) {
          if (typeof twStart === "function") {
            twStart();
          } else {
            await loadScript("js/twin-legacy.js");
            if (typeof twStart === "function") twStart();
          }
          var r1 = $("#r1"), r2 = $("#r2"), run = $("#run");
          if (r1 && r2 && typeof scen === "function") r1.oninput = r2.oninput = scen;
          if (run && typeof scen === "function") run.onclick = scen;
          if (typeof scen === "function") scen();
        } else {
          try {
            const { startDigitalTwin } = await import('./twin/index.js');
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
  render();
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
});

// Command palette input filtering
document.addEventListener("input", function(e) {
  if (e.target && e.target.id === "cmd-palette-input") {
    renderPaletteResults(e.target.value);
  }
});

// Command item click
document.addEventListener("click", function(e) {
  var item = e.target.closest(".cmd-item");
  if (item) {
    var idx = parseInt(item.getAttribute("data-idx"), 10);
    if (CMD_RESULTS[idx] && CMD_RESULTS[idx].action) {
      CMD_RESULTS[idx].action();
    }
  }
});

// Initial Bootstrap
(async function init() {
  await refresh();
  render();
  setupSSE();
  tick();
  setInterval(tick, 1000);
})();
