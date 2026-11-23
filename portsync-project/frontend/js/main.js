/* ===== Router and Real-time SSE Sync ===== */
var sseTimeout = null;

function setupSSE() {
  if (!window.EventSource) return;
  try {
    var es = new EventSource('/api/events');
    es.onmessage = function(e) {
      clearTimeout(sseTimeout);
      sseTimeout = setTimeout(async function() {
        await refresh();
        var r = (location.hash || "#dashboard").slice(1);
        if (r === "containers") board(val("q"));
        render();
      }, 200);
    };
    es.onerror = function() {
      es.close();
      setTimeout(setupSSE, 3000);
    };
  } catch (err) {
    console.warn('SSE not supported or failed to connect:', err);
  }
}

function render() {
  var r = (location.hash || "#dashboard").slice(1);
  if (!V[r]) r = "dashboard";
  twStop();
  $("#ttl").textContent = T[r];
  $("#view").innerHTML = V[r]();

  $("#nav").innerHTML = Object.keys(T).map(function(k) {
    var badge = k === "allocation" && waiting().length ? "<b>" + waiting().length + "</b>" : "";
    return `<a href="#${k}" class="${k === r ? "on" : ""}"><span>${T[k]}</span>${badge}</a>`;
  }).join("");

  if (r === "containers") {
    board();
    var q = $("#q");
    if (q) q.oninput = function() { board(this.value); };
  }

  if (r === "assistant") {
    chatDraw();
    var go = async function() {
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
    var cs2 = $("#cs2");
    if (cs2) cs2.onclick = go;
    var ciEl = $("#ci");
    if (ciEl) {
      ciEl.onkeydown = function(e) {
        if (e.key === "Enter") go();
      };
    }
  }

  if (r === "twin") {
    twStart();
    var r1 = $("#r1"), r2 = $("#r2"), run = $("#run");
    if (r1 && r2) r1.oninput = r2.oninput = scen;
    if (run) run.onclick = scen;
    scen();
  }
}

window.onhashchange = function() {
  render();
  scrollTo(0, 0);
};

var tick = function() {
  var clk = $("#clk");
  if (clk) clk.textContent = new Date().toTimeString().slice(0, 8);
  var h = $("#hl");
  if (h && D.kpis) {
    h.textContent = D.kpis.portHealthScore;
  }
};

// Initial bootstrap
(async function init() {
  await refresh();
  render();
  setupSSE();
  tick();
  setInterval(tick, 1000);
})();
