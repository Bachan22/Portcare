/* ===== Router, Live SSE Sync, DOM Morphing & View State ===== */

var sseTimeout = null;
var sseClient = null;
var sseBackoff = 1000;
var maxBackoff = 16000;
var pollInterval = null;
var typingTimer = null;

// Safe wrapper around render
function safeRender() {
  render();
}

// Global DOM Morphing / Diffing Engine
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

  // Preserve focus & cursor on inputs
  var active = document.activeElement;
  var activeSelector = null;
  var activeSelStart = null;
  var activeSelEnd = null;
  var activeVal = null;
  if (active && targetParent.contains(active)) {
    if (active.id) {
      activeSelector = "#" + active.id;
    } else if (active.getAttribute("name")) {
      activeSelector = `[name="${active.getAttribute("name")}"]`;
    }
    if ("selectionStart" in active) {
      activeSelStart = active.selectionStart;
      activeSelEnd = active.selectionEnd;
      activeVal = active.value;
    }
  }

  // Preserve scroll positions
  var scrollMap = new Map();
  targetParent.querySelectorAll("*").forEach(function(el) {
    if (el.id && (el.scrollTop > 0 || el.scrollLeft > 0)) {
      scrollMap.set(el.id, { top: el.scrollTop, left: el.scrollLeft });
    }
  });

  reconcileChildren(targetParent, newRoot);

  // Restore scroll positions
  scrollMap.forEach(function(pos, id) {
    var el = targetParent.querySelector("#" + id);
    if (el) {
      el.scrollTop = pos.top;
      el.scrollLeft = pos.left;
    }
  });

  // Restore focus if needed
  if (activeSelector) {
    var elToFocus = targetParent.querySelector(activeSelector);
    if (elToFocus) {
      elToFocus.focus();
      if (activeSelStart !== null && "setSelectionRange" in elToFocus) {
        try {
          elToFocus.setSelectionRange(activeSelStart, activeSelEnd);
        } catch(e) {}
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

    // Sync attributes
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

    // Input state preservation
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") {
      if (document.activeElement !== target) {
        if (target.value !== source.value) {
          target.value = source.value;
        }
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
    pill.className = "p ok";
    dot.className = "live-dot live";
    txt.textContent = "Live";
  } else {
    pill.className = "p wa";
    dot.className = "live-dot reconnecting";
    txt.textContent = "Reconnecting";
  }
}

// SSE Connection & Fallback
function startPollingFallback() {
  if (pollInterval) return;
  pollInterval = setInterval(async function() {
    try {
      await refresh();
      applyLiveUpdate();
    } catch (e) {
      // keep polling
    }
  }, 5000);
}

function stopPollingFallback() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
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
    };

    sseClient.onmessage = function() {
      clearTimeout(sseTimeout);
      sseTimeout = setTimeout(async function() {
        await refresh();
        applyLiveUpdate();
      }, 100);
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

// Apply Live Updates via DOM Diffing
async function applyLiveUpdate() {
  if (IS_TYPING || IS_DRAGGING) {
    PENDING_DIFF = true;
    return;
  }

  var r = (location.hash || "#dashboard").slice(1);
  if (!V[r]) r = "dashboard";

  if (r === "twin") {
    if (TW) TW.apply();
    return;
  }

  try {
    var viewEl = $("#view");
    if (viewEl && V[r]) {
      var newHtml = V[r]();
      morphDOM(viewEl, newHtml);
    }
    if (r === "containers") {
      board(val("q"));
    }
    setupChartTooltips();
  } catch (err) {
    console.error("DOM morph error on " + r + ":", err);
  }

  // Update nav badges
  var navEl = $("#nav");
  if (navEl) {
    navEl.innerHTML = Object.keys(T).map(function(k) {
      var badge = "";
      if (k === "allocation") {
        var wCount = waiting().length;
        badge = wCount ? "<b>" + wCount + "</b>" : "";
      }
      return `<a href="#${k}" class="${k === r ? "on" : ""}"><span>${T[k]}</span>${badge}</a>`;
    }).join("");
  }
}

// Main Render Function with Safe Boundary
function render() {
  var r = (location.hash || "#dashboard").slice(1);
  if (!V[r]) {
    location.hash = "#dashboard";
    r = "dashboard";
  }

  if (r !== "twin") {
    twStop();
  }

  var titleEl = $("#ttl");
  if (titleEl) titleEl.textContent = T[r] || "PortSync";

  var navEl = $("#nav");
  if (navEl) {
    navEl.innerHTML = Object.keys(T).map(function(k) {
      var badge = "";
      if (k === "allocation") {
        var wCount = waiting().length;
        badge = wCount ? "<b>" + wCount + "</b>" : "";
      }
      return `<a href="#${k}" class="${k === r ? "on" : ""}"><span>${T[k]}</span>${badge}</a>`;
    }).join("");
  }

  var viewEl = $("#view");
  if (!viewEl) return;

  try {
    viewEl.innerHTML = V[r]();
  } catch (err) {
    console.error("View rendering error on " + r + ":", err);
    viewEl.innerHTML = `
      <div class="card" style="margin:24px auto;max-width:540px;text-align:center;padding:28px">
        <div style="font-size:32px;margin-bottom:8px">⚠️</div>
        <h3 style="color:var(--bd);margin:0 0 8px">Unable to render this view</h3>
        <p style="color:var(--mu);margin:0 0 16px;font-size:13px">${esc(err.message || 'An unexpected rendering error occurred.')}</p>
        <button class="btn" onclick="render()">Retry</button>
      </div>
    `;
    return;
  }

  if (r === "containers") {
    board(val("q"));
  } else if (r === "twin") {
    twStart();
    var r1 = $("#r1"), r2 = $("#r2"), run = $("#run");
    if (r1 && r2) r1.oninput = r2.oninput = scen;
    if (run) run.onclick = scen;
    scen();
  }

  setupChartTooltips();
}

// SVG Chart Hover Tooltip
function setupChartTooltips() {
  var svg = $("#dash-chart-svg");
  var tip = $("#chart-tooltip");
  if (!svg || !tip) return;

  var pts = svg.querySelectorAll(".chart-pt");
  pts.forEach(function(pt) {
    pt.onmouseenter = function(e) {
      var val = pt.getAttribute("data-val");
      var idx = pt.getAttribute("data-idx");
      tip.textContent = "Shift " + (parseInt(idx, 10) + 1) + ": " + val + " min turnaround";
      tip.style.opacity = "1";
      tip.style.left = pt.getAttribute("cx") + "px";
      tip.style.top = (parseFloat(pt.getAttribute("cy")) - 10) + "px";
    };
    pt.onmouseleave = function() {
      tip.style.opacity = "0";
    };
  });
}

// Hash change routing
window.onhashchange = function() {
  render();
  window.scrollTo(0, 0);
};

// Clock and Dwell Ticking (Ticks nodes directly, never re-renders the whole page)
var tick = function() {
  var clk = $("#clk");
  if (clk) clk.textContent = new Date().toTimeString().slice(0, 8);

  // Tick berth dwell timers
  document.querySelectorAll(".dwell-node").forEach(function(el) {
    var berthId = el.getAttribute("data-berth");
    if (!berthId) return;
    var b = (D.berths || []).find(function(item) { return item.id === berthId; });
    if (!b || b.status !== "Occupied") return;

    b.dwell_seconds = (parseInt(b.dwell_seconds, 10) || 0) + 1;
    el.textContent = formatDwell(b.dwell_seconds);

    // Dynamic lane class update for closing or overrun
    var lane = el.closest(".berth-lane");
    if (lane) {
      if (b.dwell_seconds >= 420) {
        if (!lane.classList.contains("overrun")) {
          lane.className = "berth-lane overrun";
        }
      } else if (b.dwell_seconds >= 300) {
        if (!lane.classList.contains("closing") && !lane.classList.contains("overrun")) {
          lane.className = "berth-lane closing";
        }
      } else {
        if (!lane.classList.contains("on_track")) {
          lane.className = "berth-lane on_track";
        }
      }
    }
  });
};

// User Activity Event Listeners (Prevents UI jump while typing or dragging)
document.addEventListener("focusin", function(e) {
  if (e.target.matches("input, textarea, select")) {
    IS_TYPING = true;
  }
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
    }, 1000);
  }
});

document.addEventListener("dragstart", function() {
  IS_DRAGGING = true;
});

document.addEventListener("dragend", function() {
  IS_DRAGGING = false;
  if (PENDING_DIFF) {
    PENDING_DIFF = false;
    applyLiveUpdate();
  }
});

document.addEventListener("keydown", function(e) {
  if (e.target && e.target.id === "ci" && e.key === "Enter") {
    e.preventDefault();
    if (ACT.sendAssistant) ACT.sendAssistant();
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
