/* ===== Digital twin (separate section) ===== */
V.twin = function() {
  return `<div class="g gm">
    <div class="card" style="padding:8px">
      <div id="tw"></div>
      <p class="empty" style="padding:8px 4px 0">Drag to rotate, scroll to zoom. The scene mirrors your live berths and cranes. Dark teal cranes work, red cranes are down, orange ships wait offshore.</p>
    </div>
    <div class="card">
      <h2>What-if scenario</h2>
      <label class="r"><span>Extra cranes down <b id="v1">0</b></span><input type="range" id="r1" min="0" max="4" value="${SC.cd}"></label>
      <label class="r"><span>Extra ships arriving <b id="v2">0</b></span><input type="range" id="r2" min="0" max="4" value="${SC.xs}"></label>
      <button class="btn" id="run">Run scenario</button>
      <div id="out" style="margin-top:14px"></div>
    </div>
  </div>`;
};

var TW = null;

function twStop() {
  if (TW) {
    cancelAnimationFrame(TW.raf);
    window.removeEventListener("resize", TW.rs);
    TW = null;
  }
}

function twStart() {
  var el = $("#tw");
  if (!el) return;
  if (!window.THREE) {
    el.innerHTML = '<p class="empty">The 3D engine could not load. Check your connection and reload.</p>';
    return;
  }

  var W = el.clientWidth || 600, H = el.clientHeight || 400;
  var sc = new THREE.Scene();
  var cam = new THREE.PerspectiveCamera(45, W / H, 1, 700);
  var ren = new THREE.WebGLRenderer({ antialias: true });

  sc.background = new THREE.Color(0xdcefe9);
  cam.position.set(75, 62, 100);
  ren.setPixelRatio(Math.min(devicePixelRatio, 2));
  ren.setSize(W, H);
  el.appendChild(ren.domElement);

  sc.add(new THREE.AmbientLight(0xffffff, 0.85));
  var dl = new THREE.DirectionalLight(0xffffff, 0.7);
  dl.position.set(40, 90, 40);
  sc.add(dl);

  var ct = THREE.OrbitControls ? new THREE.OrbitControls(cam, ren.domElement) : null;
  if (ct) {
    ct.target.set(0, 4, 14);
    ct.maxPolarAngle = 1.45;
    ct.update();
  }

  function bx(p, w, h, d, c, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    m.position.set(x, y, z);
    p.add(m);
    return m;
  }

  var wt = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ color: 0x8fcfc6, roughness: 0.35 }));
  wt.rotation.x = -Math.PI / 2;
  sc.add(wt);
  bx(sc, 160, 2, 64, 0xd5e4df, 0, 1, 32);

  var pal = [0x134e4a, 0x2f7f78, 0xe6f4ef, 0x0b1d26];
  var BX = [-55, -18, 19, 56];
  var ships = [];

  (D.berths || []).forEach(function(b, i) {
    if ((b.st || b.status) !== "Occupied") return;
    var g = new THREE.Group();
    g.position.set(BX[i], 0, -8);
    sc.add(g);
    bx(g, 34, 6, 10, 0x0b1d26, 0, 3, 0);
    bx(g, 6, 7, 8, 0xf4f4f4, 13, 9.5, 0);
    for (var a = 0; a < 5; a++) {
      for (var k = 0; k < 2; k++) {
        bx(g, 5, 2.6, 8, pal[(a + k + i) % 4], -12 + a * 5.4, 7.3 + k * 2.7, 0);
      }
    }
    ships.push(g);
  });

  var cr = [];
  [-62, -48, -25, -11, 50, 64].forEach(function(x, i) {
    var g = new THREE.Group();
    g.position.set(x, 0, 3);
    sc.add(g);
    var a = bx(g, 2.5, 22, 2.5, 0x134e4a, 0, 11, 0);
    var b = bx(g, 2.5, 2, 34, 0x134e4a, 0, 22, -12);
    var t = bx(g, 3, 3, 3, 0xf28f3b, 0, 19.5, -12);
    var craneStatus = D.cranes && D.cranes[i] ? (D.cranes[i].st || D.cranes[i].status) : "Idle";
    cr.push({ a: a, b: b, t: t, p: i, s: craneStatus });
  });

  for (var r = 0; r < 5; r++) {
    for (var c = 0; c < 12; c++) {
      var n = 1 + (r * 3 + c) % 3;
      for (var k = 0; k < n; k++) {
        bx(sc, 6, 2.6, 2.8, pal[(r + c) % 4], -70 + c * 7, 2.4 + k * 2.7, 18 + r * 7);
      }
    }
  }

  bx(sc, 160, 0.4, 1, 0x555555, 0, 2.2, 58);
  bx(sc, 160, 0.4, 1, 0x555555, 0, 2.2, 61);
  for (var w = 0; w < 10; w++) {
    bx(sc, 11, 3.5, 3.2, 0x2f7f78, -70 + w * 14, 4, 59.5);
  }

  var tr = [];
  for (var i = 0; i < 6; i++) {
    tr.push(bx(sc, 5, 2.4, 2.4, 0xf28f3b, 0, 3.4, 12 + (i % 2) * 3));
  }

  var q = [];
  TW = {
    raf: 0,
    rs: function() {
      var w = el.clientWidth;
      cam.aspect = w / H;
      cam.updateProjectionMatrix();
      ren.setSize(w, H);
    },
    apply: function() {
      cr.forEach(function(c) {
        var dn = c.s === "Maintenance" || c.p < SC.cd;
        var col = dn ? 0xc8412f : 0x134e4a;
        c.dn = dn;
        c.a.material.color.setHex(col);
        c.b.material.color.setHex(col);
      });
      q.forEach(function(m) { sc.remove(m); });
      q = [];
      var n = SC.xs + waiting().length;
      for (var i = 0; i < Math.min(n, 6); i++) {
        var g = new THREE.Group();
        g.position.set(-70 + i * 28, 0, -44);
        sc.add(g);
        bx(g, 24, 5, 8, 0xf28f3b, 0, 2.5, 0);
        q.push(g);
      }
    }
  };

  window.addEventListener("resize", TW.rs);
  TW.apply();

  (function loop(t) {
    if (!TW) return;
    TW.raf = requestAnimationFrame(loop);
    t *= 0.001;
    ships.forEach(function(s, i) { s.position.y = Math.sin(t + i) * 0.3; });
    cr.forEach(function(c) { c.t.position.z = (c.dn || c.s !== "Active") ? -12 : -12 + Math.sin(t * 0.8 + c.p) * 12; });
    tr.forEach(function(m, i) { m.position.x = ((t * 8 + i * 26) % 150) - 75; });
    if (ct) ct.update();
    ren.render(sc, cam);
  })(0);
}

async function scen() {
  var r1 = $("#r1"), r2 = $("#r2");
  if (!r1 || !r2) return;
  var cd = +r1.value, xs = +r2.value;
  SC.cd = cd;
  SC.xs = xs;
  $("#v1").textContent = cd;
  $("#v2").textContent = xs;

  try {
    var res = await API.post("/api/twin/scenario", { cranesDown: cd, extraShips: xs });
    $("#out").innerHTML = `<div style="display:flex;justify-content:space-between"><span>Turnaround without PortSync</span><b style="color:var(--bd)">${res.turnaroundWithoutPortSync.toFixed(1)} min</b></div>
    <div style="display:flex;justify-content:space-between;margin:6px 0"><span>With PortSync re-planning</span><b style="color:var(--ok)">${res.turnaroundWithPortSync.toFixed(1)} min</b></div>
    <p style="color:var(--mu);margin:8px 0 0">${res.advice}</p>`;
  } catch (err) {
    var w = ST.turn + 0.85 * cd + 0.55 * xs + 0.2 * cd * xs;
    var p = ST.turn + 0.3 * cd + 0.2 * xs;
    $("#out").innerHTML = `<div style="display:flex;justify-content:space-between"><span>Turnaround without PortSync</span><b style="color:var(--bd)">${w.toFixed(1)} min</b></div>
    <div style="display:flex;justify-content:space-between;margin:6px 0"><span>With PortSync re-planning</span><b style="color:var(--ok)">${p.toFixed(1)} min</b></div>
    <p style="color:var(--mu);margin:8px 0 0">${cd + xs === 0 ? "Normal operations. No action needed." : cd >= 3 ? "Move idle cranes to the busiest berth and hold low-priority ships at anchorage." : xs >= 3 ? "Open a free berth early and allocate high-priority ships first." : "Reassign idle cranes to cover the gap."}</p>`;
  }

  if (TW) TW.apply();
}
