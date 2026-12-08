/* ===== Views (Harbour Signal v2 Redesign) ===== */
var V = {};

function emptyRecoveryBar(reasonText) {
  return `<div style="margin-top:12px;padding:14px;border:1px dashed var(--fjord-line);border-radius:var(--radius-md);background:var(--surface-subtle);text-align:center">
    <p style="font-size:12.5px;color:var(--text-dark-sec);margin:0 0 10px 0">${esc(reasonText || "No active items in queue. Generate new arrivals, register a vessel, or reset demo data.")}</p>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <button type="button" class="btn btn-primary sm" data-a="generateArrivals" data-i="3">Generate sample arrivals (3)</button>
      <button type="button" class="btn btn-secondary sm" data-a="openShipDrawer">Register vessel</button>
      <button type="button" class="btn btn-tertiary sm" data-a="resetDemoConfirm">Reset demo data</button>
    </div>
  </div>`;
}

// Helper: SVG Icons (minimal line icons, Lucide-style)
function iconSvg(name, size) {
  size = size || 16;
  var icons = {
    ship: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M12 10v4"/></svg>`,
    dock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M10 9h4v4h-4z"/></svg>`,
    crane: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M6 21V4l14 2"/><path d="M6 10h12"/><path d="M16 6v9"/><rect x="14" y="15" width="4" height="3" rx="0.5"/></svg>`,
    construction: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="8" rx="1"/><path d="M17 14v7"/><path d="M7 14v7"/><path d="M17 3v3"/><path d="M7 3v3"/><path d="M10 14 2.3 6.3"/><path d="m14 6 7.7 7.7"/><path d="m8 6 8 8"/></svg>`,
    truck: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
    driver: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    warehouse: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/></svg>`,
    building: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/></svg>`,
    anchor: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="3"/><line x1="12" y1="22" x2="12" y2="8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/></svg>`,
    dispatch: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>`,
    route: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>`,
    container: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
    package: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
    bolt: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    clock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    alert: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    alertTriangle: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    check: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    checkCircle: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
    x: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    arrowRight: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
    cpu: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/></svg>`,
    cube: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
    wrench: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
    message: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    bot: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/></svg>`,
    chart: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
    mapPin: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
    bell: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    settings: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    users: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    layoutDashboard: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>`,
    shield: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    fuel: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="15" y2="22"/><line x1="4" y1="9" x2="14" y2="9"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/></svg>`,
    globe: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    lock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    externalLink: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
    logOut: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  };
  return icons[name] || '';
}
if (typeof window !== 'undefined') window.iconSvg = iconSvg;

// 0. ===== Home Landing Page (Corporate Maritime Operations Platform) =====
V.home = function() {
  var ships = D.ships || [];
  var shipStats = Selectors.getShipStats();
  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var dispatches = D.disp || D.dispatches || [];
  var berths = berthStats.list;
  var cranes = craneStats.list;
  var vehicles = vehStats.list;
  var conts = D.conts || [];

  var atQuayConts = conts.filter(function(c) { return c.direction !== "export" && c.stage === 1; }).length;
  var inTransitConts = conts.filter(function(c) { return c.direction !== "export" && (c.stage === 2 || c.stage === 3); }).length;
  var queueConts = atQuayConts + inTransitConts;
  var pendingDispatches = dispatches.filter(function(d) { return (d.status || d.st) !== "Departed"; }).length;

  var isLoaded = !!D._loaded;
  var loadError = D._error;
  var isEmptyState = isLoaded && !loadError && ships.length === 0 && berths.length === 0 && vehicles.length === 0 && conts.length === 0;

  var rec = D.landingRec || null;
  var selectableShips = waiting().length ? waiting() : ships.slice(0, 4);
  var recShip = (rec && rec.ship) ? rec.ship : (selectableShips[0] || null);
  var recShipName = recShip ? (recShip.name || recShip.n) : null;
  var topBerth = rec && rec.defaults ? rec.defaults.berth_id : null;
  var topCrane = rec && rec.cranes && rec.cranes[0] ? rec.cranes[0] : null;
  var topVeh = rec && rec.vehicles && rec.vehicles[0] ? rec.vehicles[0] : null;
  var topDriver = rec && rec.drivers && rec.drivers[0] ? rec.drivers[0] : null;
  var topWh = rec && rec.warehouses && rec.warehouses[0] ? rec.warehouses[0] : null;
  var recWarnings = (rec && rec.warnings) ? rec.warnings : [];

  var coreModules = [
    { icon: "ship", title: "Arrivals & Berths", desc: "Track inbound vessel manifests, anchorage ETAs, and quayside berth status.", href: "#arrivals", label: "Open Arrivals" },
    { icon: "cpu", title: "Smart Allocation", desc: "Coordinate berth, crane, terminal truck, driver, and warehouse assignments with conflict locking.", href: "#allocation", label: "Open Allocation Desk" },
    { icon: "crane", title: "Equipment Management", desc: "Monitor quay crane condition, vehicle fuel levels, and active maintenance work orders.", href: "#equipment", label: "Open Equipment" },
    { icon: "driver", title: "Driver Console", desc: "Manage hauler shift availability, manifest claims, container loading, and delivery updates.", href: "#driver", label: "Open Driver Console" },
    { icon: "warehouse", title: "Yard & Cargo", desc: "Inspect container locations, reefer storage blocks, and block utilization across the terminal.", href: "#yard", label: "Open Yard & Cargo" },
    { icon: "dispatch", title: "Dispatch Management", desc: "Schedule outbound rail ICD and road convoys with port gate clearance tracking.", href: "#dispatch", label: "Open Dispatch" },
    { icon: "bolt", title: "Operations Pulse", desc: "Monitor live pipeline bottlenecks, turnaround timers, and operational alerts in one view.", href: "#pulse", label: "Open Operations Pulse" },
    { icon: "cube", title: "Digital Twin", desc: "Explore the live Three.js 3D representation of vessels, berths, cranes, trucks, and stacks.", href: "#twin", label: "Open Digital Twin" },
    { icon: "chart", title: "Insights & Analytics", desc: "Review terminal turnaround benchmarks, arrival forecasts, and asset wear reports.", href: "#insights", label: "Open Insights" }
  ];

  return `<div class="landing-page-wrap">
    <!-- 1. ENTERPRISE MARITIME HERO -->
    <section class="landing-hero" aria-label="PortSync Intelligent Port Operations">
      <div class="hero-bg-media" aria-hidden="true">
        <video id="landing-hero-video" class="hero-bg-video" autoplay muted loop playsinline preload="auto" poster="images/port-hero-video-poster.jpg">
          <source src="videos/port-hero.mp4" type="video/mp4">
        </video>
      </div>

      <div class="landing-container-hero">
        <div class="landing-hero-copy">
          <div class="landing-eyebrow-hero">Nhava Sheva Terminal · Operations</div>

          <h1 class="landing-title">
            <span class="landing-title-lead">Intelligent Port</span><br>
            <span class="landing-title-accent">Operations.</span>
          </h1>

          <p class="landing-desc">
            One platform to coordinate vessels, berths, cranes, trucks and cargo operations.
          </p>

          <div class="landing-actions">
            <a href="#admin" data-a="launchOperationsCenter" class="btn lg landing-cta-primary">
              ${iconSvg("externalLink", 16)} <span>Launch Operations Center</span>
            </a>
            <a href="#twin" class="btn lg landing-cta-secondary">
              ${iconSvg("cube", 16)} <span>Explore Digital Twin</span>
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. LIVE PORT OVERVIEW (REAL BACKEND KPIs) -->
    <section class="landing-section reveal-on-scroll" id="landing-telemetry-section">
      <div class="landing-container">
        <div class="landing-section-toprow">
          <div>
            <div class="landing-eyebrow">LIVE PORT OVERVIEW</div>
            <h2 class="landing-section-title">Terminal Status Summary</h2>
            <p class="landing-section-desc">
              Real-time operational counts read directly from the active Nhava Sheva Terminal database.
            </p>
          </div>
          <a href="#pulse" class="btn sm landing-outline-btn">
            <span>Open Operations Pulse</span> ${iconSvg("arrowRight", 14)}
          </a>
        </div>

        ${loadError ? `
          <div class="landing-state-box is-error" role="alert">
            <p style="color:#C58A24;font-weight:600;margin-bottom:6px">Telemetry Connection Interrupted</p>
            <p style="color:#657581;font-size:13.5px;margin-bottom:12px">${esc(loadError)}</p>
            <button type="button" class="btn sm landing-cta-primary" data-a="retryStateRefresh">Retry Sync</button>
          </div>
        ` : (!isLoaded ? `
          <div class="landing-metrics-grid" aria-busy="true" aria-label="Loading port overview">
            ${[1,2,3,4,5,6].map(function() {
              return `<div class="landing-metric-card">
                <div class="landing-skeleton-line" style="width:60%"></div>
                <div class="landing-skeleton-line" style="height:26px;width:45%"></div>
                <div class="landing-skeleton-line" style="width:75%"></div>
              </div>`;
            }).join("")}
          </div>
        ` : (isEmptyState ? `
          <div class="landing-state-box">
            <p style="color:#243746;font-weight:600;margin-bottom:6px">No Active Terminal Records</p>
            <p style="color:#657581;font-size:13.5px;margin-bottom:12px">Register an incoming vessel or generate sample arrivals to populate live overview metrics.</p>
            <button type="button" class="btn sm landing-cta-primary" data-a="generateArrivals" data-i="3">Generate Sample Arrivals</button>
          </div>
        ` : `
          <div class="landing-metrics-grid">
            <div class="landing-metric-card">
              <div class="metric-top">
                <span class="metric-label">Vessels in Port</span>
                <span class="metric-badge teal">${shipStats.docked} Docked</span>
              </div>
              <div class="metric-val" data-count-target="${shipStats.atPort}">${shipStats.atPort}</div>
              <div class="metric-sub">${shipStats.approaching} approaching · ${shipStats.waiting} pending</div>
            </div>

            <div class="landing-metric-card ${berthStats.vacant === 0 ? 'is-alert' : ''}">
              <div class="metric-top">
                <span class="metric-label">Available Berths</span>
                <span class="metric-badge ${berthStats.vacant === 0 ? 'amber' : 'teal'}">${berthStats.occupied}/${berthStats.total} Occupied</span>
              </div>
              <div class="metric-val" data-count-target="${berthStats.vacant}">${berthStats.vacant}</div>
              <div class="metric-sub">${berthStats.maintenance} in maintenance</div>
            </div>

            <div class="landing-metric-card ${craneStats.maintenance > 0 ? 'is-alert' : ''}">
              <div class="metric-top">
                <span class="metric-label">Active Cranes</span>
                <span class="metric-badge teal">${craneStats.idle} Idle</span>
              </div>
              <div class="metric-val" data-count-target="${craneStats.active}">${craneStats.active}</div>
              <div class="metric-sub">of ${cranes.length} cranes · ${craneStats.maintenance} maintenance</div>
            </div>

            <div class="landing-metric-card">
              <div class="metric-top">
                <span class="metric-label">Containers in Queue</span>
                <span class="metric-badge teal">${inTransitConts} Transit</span>
              </div>
              <div class="metric-val" data-count-target="${queueConts}">${queueConts}</div>
              <div class="metric-sub">${atQuayConts} at quay · ${conts.length} total tracked</div>
            </div>

            <div class="landing-metric-card ${vehStats.lowFuel.length > 0 ? 'is-alert' : ''}">
              <div class="metric-top">
                <span class="metric-label">Active Trucks</span>
                <span class="metric-badge ${vehStats.lowFuel.length > 0 ? 'amber' : 'teal'}">${vehStats.idle} Idle</span>
              </div>
              <div class="metric-val" data-count-target="${vehStats.active}">${vehStats.active}</div>
              <div class="metric-sub">of ${vehicles.length} fleet · ${vehStats.lowFuel.length} low fuel</div>
            </div>

            <div class="landing-metric-card">
              <div class="metric-top">
                <span class="metric-label">Pending Dispatches</span>
                <span class="metric-badge teal">${dispatches.length} Total</span>
              </div>
              <div class="metric-val" data-count-target="${pendingDispatches}">${pendingDispatches}</div>
              <div class="metric-sub">Rail ICD &amp; road gate queue</div>
            </div>
          </div>
        `))}
      </div>
    </section>

    <!-- 3. CORE MODULES SECTION -->
    <section class="landing-section landing-section-white reveal-on-scroll" id="landing-modules-section">
      <div class="landing-container" id="landing-about-section">
        <div class="landing-section-header-left">
          <div class="landing-eyebrow">CORE MODULES</div>
          <h2 class="landing-section-title">Integrated Port Operations Suite</h2>
          <p class="landing-section-desc">
            Direct operational modules connecting vessel arrivals, berth and asset allocation, yard inventory, 3D visualization, and inland dispatch.
          </p>
        </div>

        <div class="landing-modules-grid landing-modules-grid-9">
          ${coreModules.map(function(m) {
            return `<a href="${esc(m.href)}" class="module-card">
              <div>
                <div class="module-card-icon" aria-hidden="true">${iconSvg(m.icon, 18)}</div>
                <h3>${esc(m.title)}</h3>
                <p>${esc(m.desc)}</p>
              </div>
              <span class="module-card-link"><span>${esc(m.label)}</span> ${iconSvg("arrowRight", 13)}</span>
            </a>`;
          }).join("")}
        </div>
      </div>
    </section>

    <!-- 4. DIGITAL TWIN PREVIEW -->
    <section class="landing-section landing-section-maritime reveal-on-scroll" id="landing-twin-section">
      <div class="landing-container">
        <div class="landing-section-toprow" style="margin-bottom:24px">
          <div>
            <div class="landing-eyebrow on-dark">LIVE 3D DIGITAL TWIN</div>
            <h2 class="landing-section-title on-dark">Spatial Terminal Preview</h2>
            <p class="landing-section-desc on-dark">
              Live Three.js WebGL model of Nhava Sheva Terminal synchronized with vessel berths, quay cranes, terminal trucks, and yard containers.
            </p>
          </div>
          <a href="#twin" class="btn lg landing-cta-primary">
            ${iconSvg("cube", 16)} <span>Open Full Digital Twin</span>
          </a>
        </div>

        <div class="landing-twin-frame">
          <div class="landing-twin-hud-top">
            <div class="twin-hud-chips">
              <span class="twin-hud-chip"><b>${shipStats.docked}</b> Docked · <b>${shipStats.waiting}</b> Waiting</span>
              <span class="twin-hud-chip"><b>${berthStats.occupied}/${berthStats.total}</b> Berths Occupied</span>
              <span class="twin-hud-chip"><b>${craneStats.active}/${craneStats.total}</b> Cranes Active</span>
              <span class="twin-hud-chip"><b>${vehicles.length}</b> Trucks · <b>${conts.length}</b> Containers</span>
            </div>
            <span class="landing-twin-live-label">LIVE WEBGL</span>
          </div>

          <div class="landing-twin-canvas" id="landing-twin-canvas" data-key="landing-twin-canvas" aria-label="Interactive 3D Digital Twin of Nhava Sheva Terminal">
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:#DCE3E7;font-family:var(--dm-font-mono);font-size:12px;gap:10px">
              <span>Loading live 3D terminal viewport...</span>
              <a href="#twin" class="btn sm landing-cta-secondary">Open Fullscreen Digital Twin</a>
            </div>
          </div>

          <div class="landing-twin-hud-bottom">
            <span>Left drag: Orbit · Scroll: Zoom · Right drag: Pan · Click any asset to inspect</span>
            <a href="#twin" style="color:#FFFFFF;text-decoration:none;font-weight:500">Launch Dedicated 3D Twin Workspace</a>
          </div>
        </div>
      </div>
    </section>

    <!-- 5. SMART ALLOCATION SECTION (GENUINE BACKEND RECOMMENDATIONS) -->
    <section class="landing-section reveal-on-scroll" id="landing-allocation-section">
      <div class="landing-container">
        <div class="landing-split-grid">
          <div>
            <div class="landing-eyebrow">SMART ALLOCATION</div>
            <h2 class="landing-section-title">Coordinated Resource Assignment</h2>
            <p class="landing-section-desc" style="margin-bottom:20px">
              PortSync evaluates active constraints before locking a berth assignment, scoring candidate quay cranes, terminal trucks, drivers, and storage blocks together inside a single transaction.
            </p>

            <div class="alloc-steps-list">
              <div class="alloc-step-row">
                <strong>1. Berth Compatibility &amp; Locking</strong>
                <span>Matches vessel priority and ETA against vacant berths with atomic SQLite conflict protection.</span>
              </div>
              <div class="alloc-step-row">
                <strong>2. Crane Readiness Check</strong>
                <span>Ranks active ship-to-shore cranes by mechanical health score and berth proximity.</span>
              </div>
              <div class="alloc-step-row">
                <strong>3. Truck &amp; Driver Dispatch Match</strong>
                <span>Pairs fueled terminal tractors with certified drivers within maximum shift hours.</span>
              </div>
              <div class="alloc-step-row">
                <strong>4. Warehouse Headroom &amp; Gate Corridor</strong>
                <span>Directs discharged cargo to storage blocks with available capacity and valid dispatch routes.</span>
              </div>
            </div>

            <div style="margin-top:20px">
              <a href="#allocation" class="btn lg landing-cta-primary">
                ${iconSvg("check", 16)} <span>Open Allocation Desk</span>
              </a>
            </div>
          </div>

          <div class="ai-alloc-panel" aria-live="polite">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap">
              <div>
                <div class="landing-eyebrow" style="margin-bottom:2px;font-size:10.5px">LIVE RECOMMENDATION (/API/ALLOCATION/RECOMMEND)</div>
                <h3 style="margin:0;font-size:17px;color:#243746">${recShipName ? esc(recShipName) : 'No Active Vessels'}</h3>
              </div>
              ${recShip ? `<span class="metric-badge ${recShip.priority === 'High' ? 'amber' : 'teal'}">${esc(recShip.priority)} Priority · ${recShip.container_count || nbox(recShipName)} TEU</span>` : ''}
            </div>

            ${selectableShips.length > 1 ? `
              <div class="ai-ship-tabs" role="tablist" aria-label="Select vessel recommendation">
                ${selectableShips.slice(0, 4).map(function(s) {
                  var sName = s.name || s.n;
                  var isSel = sName === recShipName;
                  return `<button type="button" class="ai-ship-tab ${isSel ? 'active' : ''}" data-a="pickLandingShip" data-i="${esc(sName)}">${esc(sName)}</button>`;
                }).join("")}
              </div>
            ` : ''}

            ${rec ? `
              <div class="ai-factor-list">
                <div class="ai-factor-row">
                  <div class="ai-factor-head">
                    <span class="ai-factor-title">Berth Allocation</span>
                    <span class="ai-factor-val">${topBerth ? 'Berth ' + esc(topBerth) + ' · Vacant' : 'No Vacant Berth'}</span>
                  </div>
                  <div class="ai-score-bar-track"><div class="ai-score-bar-fill ${topBerth ? '' : 'amber'}" style="width:${topBerth ? '100' : '20'}%"></div></div>
                </div>

                <div class="ai-factor-row">
                  <div class="ai-factor-head">
                    <span class="ai-factor-title">Quay Crane Selection</span>
                    <span class="ai-factor-val">${topCrane ? esc(topCrane.id) + ' · Score ' + topCrane.score + '/100 (Health ' + topCrane.health + '%)' : 'Unavailable'}</span>
                  </div>
                  <div class="ai-score-bar-track"><div class="ai-score-bar-fill" style="width:${topCrane ? topCrane.score : 0}%"></div></div>
                </div>

                <div class="ai-factor-row">
                  <div class="ai-factor-head">
                    <span class="ai-factor-title">Terminal Truck</span>
                    <span class="ai-factor-val">${topVeh ? esc(topVeh.id) + ' · Score ' + topVeh.score + '/100 (Fuel ' + Math.round(topVeh.fuel) + '%)' : 'Unavailable'}</span>
                  </div>
                  <div class="ai-score-bar-track"><div class="ai-score-bar-fill" style="width:${topVeh ? topVeh.score : 0}%"></div></div>
                </div>

                <div class="ai-factor-row">
                  <div class="ai-factor-head">
                    <span class="ai-factor-title">Driver Assignment</span>
                    <span class="ai-factor-val">${topDriver ? esc(topDriver.name) + ' · ' + topDriver.hours + 'h shift' : 'Unavailable'}</span>
                  </div>
                  <div class="ai-score-bar-track"><div class="ai-score-bar-fill ${topDriver ? '' : 'amber'}" style="width:${topDriver ? topDriver.score : 0}%"></div></div>
                </div>

                <div class="ai-factor-row">
                  <div class="ai-factor-head">
                    <span class="ai-factor-title">Warehouse &amp; Dispatch Route</span>
                    <span class="ai-factor-val">${topWh ? esc(topWh.name) + ' (' + topWh.free_pct + '% free)' : 'Yard Check'} · ${rec.defaults ? esc(rec.defaults.dispatch_route) : ''}</span>
                  </div>
                  <div class="ai-score-bar-track"><div class="ai-score-bar-fill" style="width:${topWh ? topWh.free_pct : 50}%"></div></div>
                </div>
              </div>

              ${recWarnings.length ? `
                <div style="margin-top:12px;padding:9px 12px;border-radius:6px;background:rgba(197,138,36,0.12);border:1px solid rgba(197,138,36,0.4);font-size:12px;color:#8A5A10">
                  ${esc(recWarnings.join(' · '))}
                </div>
              ` : `
                <div style="margin-top:12px;padding:9px 12px;border-radius:6px;background:rgba(8,126,139,0.08);border:1px solid rgba(8,126,139,0.28);font-family:var(--dm-font-mono);font-size:11.5px;color:#142B3B">
                  Constraint check passed · Est. dispatch ${rec.defaults ? esc(rec.defaults.estimated_time) : 'Scheduled'}
                </div>
              `}
            ` : `
              <div class="landing-state-box" style="margin-top:0">
                <p style="color:#657581;font-size:13px;margin:0">Waiting for allocation recommendation from backend...</p>
              </div>
            `}
          </div>
        </div>
      </div>
    </section>

    <!-- 6. FOOTER (PRIMARY NAVY) -->
    <footer class="landing-footer" id="landing-footer">
      <div class="landing-container">
        <div class="footer-grid">
          <div class="footer-brand">
            <div style="display:flex;align-items:center;gap:10px">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#087E8B" stroke-width="2.2"><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/></svg>
              <b style="font-family:var(--dm-font-heading);font-size:17px;color:#FFFFFF">PortSync</b>
            </div>
            <p style="font-size:13px;color:#DCE3E7;margin-top:10px;line-height:1.55">
              Enterprise maritime terminal platform coordinating vessels, berths, quay cranes, terminal trucks, yard storage, and inland dispatch.
            </p>
          </div>

          <div class="footer-links-col">
            <h4>Navigation</h4>
            <a href="#home" data-a="scrollLandingTop">Home</a>
            <a href="#pulse">Operations Pulse</a>
            <a href="#twin">Digital Twin</a>
            <a href="#insights">Insights &amp; Analytics</a>
          </div>

          <div class="footer-links-col">
            <h4>Operations Modules</h4>
            <a href="#arrivals">Arrivals &amp; Berths</a>
            <a href="#allocation">Smart Allocation</a>
            <a href="#equipment">Equipment Management</a>
            <a href="#driver">Driver Console</a>
            <a href="#yard">Yard &amp; Cargo</a>
            <a href="#dispatch">Dispatch Management</a>
          </div>

          <div class="footer-links-col">
            <h4>Terminal System</h4>
            <span>Nhava Sheva Terminal · JNPT</span>
            <span>Sync: Server-Sent Events</span>
            <span>Database: SQLite WAL</span>
            <span>3D Engine: Three.js WebGL</span>
          </div>
        </div>

        <div class="footer-bottom">
          <span>© 2026 PortSync. All rights reserved.</span>
          <div style="display:flex;gap:16px;flex-wrap:wrap">
            <a href="#admin" data-a="launchOperationsCenter">Operations Center</a>
            <a href="#twin">Digital Twin</a>
            <a href="#insights">Insights</a>
          </div>
        </div>
      </div>
    </footer>
  </div>`;
};

// 1. ===== Pulse (Home Control Room Hero) =====
V.pulse = function() {
  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var shipStats = Selectors.getShipStats();
  var k = D.kpis || {
    portHealthScore: 70,
    healthBand: "Watch",
    dockOccupancy: { percent: berthStats.occupancyPct, occupied: berthStats.occupied, total: berthStats.total },
    avgTurnaround: 6.2,
    fleetAvailability: { percent: 75, available: vehStats.idle + vehStats.active, total: vehStats.total },
    idleCranes: { count: craneStats.idle, total: craneStats.total },
    pipelineCounts: [0, 0, 0, 0, 0],
    trend: ST.trend
  };

  var actions = D.actions || [];
  var topActions = actions.slice(0, 5);
  var extraActions = actions.slice(5);

  var cntApproach = shipStats.approaching;
  var cntDocked = shipStats.docked;
  var cntWorking = craneStats.active;
  var cntYard = (k.pipelineCounts && k.pipelineCounts[2]) || 0;
  var cntDisp = (D.disp || []).filter(function(d) { return d.status !== "Delivered"; }).length;

  var score = k.portHealthScore || 70;
  var hInfo = healthBand(score);
  var trend = k.trend || [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2];
  var minT = Math.min.apply(null, trend) - 0.5;
  var maxT = Math.max.apply(null, trend) + 0.5;
  var pts = trend.map(function(val, idx) {
    var x = 15 + (idx / Math.max(1, trend.length - 1)) * 170;
    var y = 50 - ((val - minT) / (maxT - minT)) * 40;
    return { x: x, y: y };
  });
  var polyPts = pts.map(function(p) { return p.x + "," + p.y; }).join(" ");
  var lastPt = pts[pts.length - 1] || { x: 185, y: 25 };

  function renderActionRow(act) {
    return `<div class="action-card ${esc(act.severity)}">
      <div class="action-card-text">
        <h4>${esc(act.title)}</h4>
        <p>${esc(act.detail)}</p>
      </div>
      <div style="flex-shrink:0">
        <button class="btn btn-primary sm" data-a="${esc(act.action || act.actionType || 'pickShip')}" data-i="${esc(act.target || act.actionTarget || '')}">
          ${esc(act.buttonText || act.actionLabel || 'Action')}
        </button>
      </div>
    </div>`;
  }

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Operations Pulse</h2>
        <p>Live overview of vessels, dock-side cargo flow, and priority tasks.</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        ${iconSvg("ship", 14)} <span>Register Vessel</span>
      </button>
    </div>

    <!-- Slim 5-Step Pipeline Bar -->
    <div class="pipeline-bar">
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntApproach}</span>
        <span class="pipeline-step-label">Approaching</span>
        <span class="pipeline-step-sub">Inbound vessels</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntDocked}</span>
        <span class="pipeline-step-label">At Berth</span>
        <span class="pipeline-step-sub">${berthStats.occupied} / ${berthStats.total} berths (${berthStats.occupancyPct}%)</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntWorking}</span>
        <span class="pipeline-step-label">Discharging</span>
        <span class="pipeline-step-sub">${craneStats.active} / ${craneStats.total} cranes active</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntYard}</span>
        <span class="pipeline-step-label">Dock Side / Yard</span>
        <span class="pipeline-step-sub">Containers in slots</span>
      </div>
      <div class="pipeline-step-card">
        <span class="pipeline-step-count">${cntDisp}</span>
        <span class="pipeline-step-label">Dispatches</span>
        <span class="pipeline-step-sub">Rail &amp; Road plans</span>
      </div>
    </div>

    <div class="grid-12">
      <!-- Left: Prioritised Actions (Max 5 + Show all) -->
      <div class="col-7">
        <div class="panel-light">
          <div class="panel-header">
            <h3>${iconSvg("bolt", 16)} <span>Priority Actions</span></h3>
            <span class="subtitle">${actions.length} tasks</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px">
            ${topActions.length ? topActions.map(renderActionRow).join("") : '<p style="font-size:13.5px;color:var(--status-ok);margin:0">All berths, equipment, and vessels are operating normally.</p>'}
          </div>
          ${extraActions.length ? `
            <details style="margin-top:12px">
              <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--accent)">Show all (${extraActions.length} more)</summary>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
                ${extraActions.map(renderActionRow).join("")}
              </div>
            </details>
          ` : ''}
        </div>
      </div>

      <!-- Right: Health & Turnaround Summary -->
      <div class="col-5">
        <div class="panel-light" style="display:flex;flex-direction:column;gap:14px">
          <div class="panel-header" style="margin-bottom:0">
            <h3><span>Port Health &amp; Turnaround</span></h3>
            <span class="badge-tag ${hInfo.cls}">${esc(hInfo.band)}</span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
            <div>
              <div style="font-size:12px;color:var(--text-secondary)">Port health score <span title="Weighted score from berth flow, truck availability, crane health, and yard headroom">(?)</span></div>
              <div style="display:flex;align-items:baseline;gap:6px;margin-top:4px">
                <span style="font-family:var(--font-mono);font-size:28px;font-weight:700;color:var(--text-primary)">${score}</span>
                <span style="font-size:13px;color:var(--text-muted)">/ 100</span>
              </div>
            </div>
            <div style="flex:1;max-width:160px">
              <div class="stat-bar"><div class="stat-bar-fill ${hInfo.cls}" style="width:${score}%"></div></div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:6px;text-align:right">${berthStats.occupied} / ${berthStats.total} berths occupied</div>
            </div>
          </div>

          <div style="padding:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px">
              <span style="font-size:12.5px;color:var(--text-secondary)">Average Turnaround</span>
              <span style="font-family:var(--font-mono);font-size:13px;color:var(--accent);font-weight:700">${k.avgTurnaround.toFixed(1)} min</span>
            </div>
            <svg width="100%" height="50" viewBox="0 0 200 55" preserveAspectRatio="none">
              <polyline fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}"/>
              <circle cx="${lastPt.x}" cy="${lastPt.y}" r="4" fill="var(--accent)"/>
            </svg>
          </div>

          <div style="display:flex;gap:10px">
            <div style="flex:1;padding:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
              <div style="font-size:12px;color:var(--text-secondary)">Trucks Available</div>
              <div style="font-family:var(--font-mono);font-size:16px;font-weight:700;margin-top:2px">${vehStats.idle} / ${vehStats.total}</div>
            </div>
            <div style="flex:1;padding:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md)">
              <div style="font-size:12px;color:var(--text-secondary)">Cranes Idle</div>
              <div style="font-family:var(--font-mono);font-size:16px;font-weight:700;margin-top:2px">${craneStats.idle} / ${craneStats.total}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 2. ===== Arrivals & Berths (Clean List & Thin Progress Bars) =====
V.arrivals = function() {
  var berths = D.berths || [];
  var ships = D.ships || [];
  var approaching = ships.filter(function(s) { return s.status === "Approaching"; });
  var departed = ships.filter(function(s) { return s.status === "Departed"; });

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Arrivals &amp; Berths</h2>
        <p>Inbound vessel queue and berth turnaround timers.</p>
      </div>
      <button class="btn btn-primary sm" data-a="openShipDrawer">
        ${iconSvg("ship", 14)} <span>Register Vessel</span>
      </button>
    </div>

    <!-- Inbound Vessels Row -->
    <div class="panel-light" style="margin-bottom:16px">
      <div class="panel-header">
        <h3>${iconSvg("ship", 16)} <span>Inbound Vessels</span></h3>
        <span class="subtitle">${approaching.length} approaching</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px">
        ${approaching.length ? approaching.map(function(s) {
          var name = s.name || s.n;
          return `<div style="background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md);padding:10px 12px;flex:1 1 240px;max-width:340px;min-width:0;display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div style="min-width:0">
              <b style="font-size:14px;display:block;overflow-wrap:break-word">${esc(name)}</b>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">ETA ${s.eta_min || s.e || 15} min · ${nbox(name)} containers</div>
            </div>
            <button class="btn btn-secondary sm" style="flex-shrink:0" data-a="arr" data-i="${esc(name)}">Arrive</button>
          </div>`;
        }).join("") : `<div style="width:100%">${emptyRecoveryBar("No inbound vessels. Generate sample arrivals or register a new vessel.")}</div>`}
      </div>
    </div>

    <!-- Berths Clean List -->
    <div class="panel-light">
      <div class="panel-header">
        <h3>${iconSvg("dock", 16)} <span>Berths</span></h3>
        <span class="subtitle">${berths.length} berths · 7-minute turnaround limit</span>
      </div>
      <div style="overflow-x:auto">
        <table class="port-table">
          <thead>
            <tr>
              <th>Berth</th>
              <th>Vessel</th>
              <th>Elapsed vs 7m Limit</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${berths.map(function(b) {
              var win = b.window || { dwell_seconds: b.dwell_seconds || 0, window_state: "on_track" };
              var isOcc = b.status === "Occupied";
              var shipName = b.ship && b.ship !== "-" ? b.ship : (b.ship_id && b.ship_id !== "-" ? b.ship_id : "Vacant");
              var dwellSec = win.dwell_seconds || 0;
              var pct = Math.min(100, Math.round((dwellSec / 420) * 100));
              var barCls = dwellSec > 420 ? "bd" : (dwellSec >= 300 ? "wa" : "ok");
              var winLabel = dwellSec > 420 ? "Overrun" : (dwellSec >= 300 ? "Closing" : "On track");

              return `<tr>
                <td><b style="font-family:var(--font-mono)">${esc(b.id)}</b></td>
                <td>${isOcc ? `<b>${esc(shipName)}</b>` : `<span style="color:var(--text-muted)">Vacant</span>`}</td>
                <td style="min-width:160px">
                  ${isOcc ? `
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                      <span class="dwell-node" data-berth="${esc(b.id)}" style="font-family:var(--font-mono)">${formatDwell(dwellSec)}</span>
                      <span style="color:var(--text-muted)">/ 7m</span>
                    </div>
                    <div class="stat-bar"><div class="stat-bar-fill ${barCls}" style="width:${pct}%"></div></div>
                  ` : '<span style="color:var(--text-muted)">—</span>'}
                </td>
                <td>
                  ${isOcc ? `<span class="badge-tag ${barCls}">${winLabel}</span>` : `<span class="badge-tag ${b.status === 'Maintenance' ? 'bd' : ''}">${esc(b.status)}</span>`}
                </td>
                <td>
                  ${isOcc ? `<button class="btn btn-primary sm" data-a="dep" data-i="${esc(shipName)}">Depart</button>` : `
                    <button class="btn btn-secondary sm" data-a="tb" data-i="${esc(b.id)}">${b.status === "Vacant" ? "Set Maintenance" : "Reopen"}</button>
                  `}
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>

      ${departed.length ? `
        <details style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle)">
          <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--text-secondary)">Completed (${departed.length} departed)</summary>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
            ${departed.map(function(s) {
              return `<span class="summary-chip"><b>${esc(s.name || s.n)}</b> · ${(s.turnaround_min || 6.2).toFixed(1)} min <span class="badge-tag ok">Departed</span></span>`;
            }).join("")}
          </div>
        </details>
      ` : ''}
    </div>
  </div>`;
};

// 3. ===== Allocation Desk (Dark Zone, Boarding-Pass Ticket) =====
V.allocation = function() {
  var waitingVessels = waiting();
  var rec = REC;
  var selectedShip = SEL || (waitingVessels[0] ? (waitingVessels[0].name || waitingVessels[0].n) : null);
  var targetShip = (D.ships || []).find(function(s) { return (s.name || s.n) === selectedShip; });
  var berthStats = Selectors.getBerthStats();
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var whStats = Selectors.getWarehouseStats();
  var k = D.kpis || { avgTurnaround: 6.2, idleCranes: { count: craneStats.idle }, dockOccupancy: { occupied: berthStats.occupied, total: berthStats.total } };

  var berths = berthStats.list.filter(function(b) { return b.status === "Vacant"; });
  if (!berths.length && berthStats.list.length) berths = berthStats.list;

  var cranes = craneStats.list.filter(function(c) { return c.status === "Idle"; });
  if (!cranes.length && craneStats.list.length) cranes = craneStats.list;

  var vehicles = vehStats.list.filter(function(v) { return v.status === "Idle"; });
  if (!vehicles.length && vehStats.list.length) vehicles = vehStats.list;

  var rawDrivers = D.drivers || [];
  var availableDrivers = rawDrivers.filter(function(d) { return (d.duty || d.status) === "Available"; });
  var drivers = availableDrivers.length ? availableDrivers : rawDrivers;

  var warehouses = whStats.list;

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Allocation Desk</h2>
        <p>Assign berth, crane, truck, driver, warehouse, and dispatch for waiting vessels.</p>
      </div>
    </div>

    <!-- Slim Before -> After Impact Strip -->
    <div class="impact-strip">
      <div class="impact-strip-item">
        <span style="color:var(--text-secondary)">Turnaround</span>
        <b style="font-family:var(--font-mono)">${k.avgTurnaround.toFixed(1)} min → <span style="color:var(--status-ok)">5.8 min</span></b>
      </div>
      <div class="impact-strip-item">
        <span style="color:var(--text-secondary)">Berth occupancy</span>
        <b style="font-family:var(--font-mono)">${berthStats.occupied}/${berthStats.total} → <span style="color:var(--accent)">${Math.min(berthStats.total, berthStats.occupied + 1)}/${berthStats.total}</span></b>
      </div>
      <div class="impact-strip-item">
        <span style="color:var(--text-secondary)">Cranes idle</span>
        <b style="font-family:var(--font-mono)">${craneStats.idle} → ${Math.max(0, craneStats.idle - 1)} idle</b>
      </div>
    </div>

    <div class="grid-12">
      <!-- Left: Waiting Vessels Queue -->
      <div class="col-4">
        <div class="panel-light">
          <div class="panel-header">
            <h3><span>Waiting Vessels</span></h3>
            <span class="badge-tag ok">${waitingVessels.length} in queue</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${waitingVessels.length ? waitingVessels.map(function(s) {
              var name = s.name || s.n;
              var isSel = name === selectedShip;
              return `<div style="background:${isSel ? 'var(--accent-soft)' : 'var(--surface-subtle)'};border:1px solid ${isSel ? 'var(--accent)' : 'var(--border-subtle)'};border-radius:var(--radius-md);padding:10px 12px;cursor:pointer" data-a="pickShip" data-i="${esc(name)}">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <b style="font-size:14px;color:var(--text-primary)">${esc(name)}</b>
                  <span class="badge-tag ${prc(s.priority)}">${esc(s.priority || "Medium")}</span>
                </div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px">${nbox(name)} containers · ${esc(s.cargo_type || "General")}</div>
              </div>`;
            }).join("") : emptyRecoveryBar("No vessels currently waiting in queue. Generate arrivals or register a vessel to continue.")}
          </div>
        </div>
      </div>

      <!-- Right: Single Ticket Card with 2-Column 6-Field Form -->
      <div class="col-8">
        ${targetShip ? `
          <div class="ticket-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--border-subtle)">
              <div>
                <h3 style="font-size:18px;margin:0">${esc(targetShip.name || targetShip.n)}</h3>
                <div style="font-size:13px;color:var(--text-secondary)">${nbox(targetShip.name || targetShip.n)} containers · ${esc(targetShip.cargo_type || "General")} · ${esc(targetShip.priority || "Medium")} priority</div>
              </div>
              <span class="badge-tag ok">Ready to assign</span>
            </div>

            <div class="alloc-form-grid">
              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>1. Berth</span>
                  <div class="pop-wrap" data-pop="ab">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ab' ? 'active' : ''}" data-a="togglePop" data-i="ab">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ab' ? 'show' : ''}">
                      <h5><span>Berth Score</span><button class="pop-close" data-a="closeWhyPop" aria-label="Close">${iconSvg("x", 12)}</button></h5>
                      <div class="factor-row"><span>Draft clearance:</span><b>100%</b></div>
                      <div class="factor-row"><span>Turnaround fit:</span><b>95%</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ab">${opt((rec && rec.recommendation && rec.recommendation.berth && rec.recommendation.berth.candidates ? rec.recommendation.berth.candidates.map(function(c){return [c.id, c.id + ' (' + c.score + ' pts)'];}) : berths.map(function(b){return [b.id, b.id + ' (' + (b.status || 'Vacant') + ')'];})), rec && rec.recommendation ? rec.recommendation.berth.choice : (berths[0] ? berths[0].id : 'B1'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>2. Crane</span>
                  <div class="pop-wrap" data-pop="ac">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ac' ? 'active' : ''}" data-a="togglePop" data-i="ac">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ac' ? 'show' : ''}">
                      <h5><span>Crane Score</span><button class="pop-close" data-a="closeWhyPop" aria-label="Close">${iconSvg("x", 12)}</button></h5>
                      <div class="factor-row"><span>Health:</span><b>95%</b></div>
                      <div class="factor-row"><span>Proximity:</span><b>92%</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ac">${opt((rec && rec.recommendation && rec.recommendation.crane && rec.recommendation.crane.candidates ? rec.recommendation.crane.candidates.map(function(c){return [c.id, 'Crane ' + c.id + ' (' + c.score + ' pts)'];}) : cranes.map(function(c){return [c.id, 'Crane ' + c.id + ' (' + (c.status || 'Idle') + ')'];})), rec && rec.recommendation ? rec.recommendation.crane.choice : (cranes[0] ? cranes[0].id : 'QC-03'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>3. Truck</span>
                  <div class="pop-wrap" data-pop="at">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'at' ? 'active' : ''}" data-a="togglePop" data-i="at">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'at' ? 'show' : ''}">
                      <h5><span>Truck Score</span><button class="pop-close" data-a="closeWhyPop" aria-label="Close">${iconSvg("x", 12)}</button></h5>
                      <div class="factor-row"><span>Fuel &amp; health:</span><b>90%</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="at">${opt(vehicles.map(function(v){return [v.id, 'Truck ' + v.id + ' (Fuel ' + Math.round(v.fuel_pct || 85) + '%)'];}), rec && rec.recommendation ? rec.recommendation.vehicle.choice : (vehicles[0] ? vehicles[0].id : 'TRK-101'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>4. Driver</span>
                  <div class="pop-wrap" data-pop="ad">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ad' ? 'active' : ''}" data-a="togglePop" data-i="ad">Why?</button>
                    <div class="pop-box pop-down ${window.ACTIVE_WHY_POP === 'ad' ? 'show' : ''}">
                      <h5><span>Driver Score</span><button class="pop-close" data-a="closeWhyPop" aria-label="Close">${iconSvg("x", 12)}</button></h5>
                      <div class="factor-row"><span>Shift availability:</span><b>Ready</b></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ad">${opt(drivers.map(function(d){return [d.name, d.name + ' (' + (d.duty || d.status || 'Available') + ')'];}), rec && rec.recommendation && rec.recommendation.driver ? rec.recommendation.driver.choice : (drivers[0] ? drivers[0].name : 'Ravi Patil'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>5. Warehouse Block</span>
                  <div class="pop-wrap" data-pop="aw">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'aw' ? 'active' : ''}" data-a="togglePop" data-i="aw">Why?</button>
                    <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'aw' ? 'show' : ''}">
                      <h5><span>Warehouse Headroom</span><button class="pop-close" data-a="closeWhyPop" aria-label="Close">${iconSvg("x", 12)}</button></h5>
                      <div class="factor-row"><span>Lowest utilization selected first</span></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="aw">${opt(warehouses.map(function(w){return [w.id || w.name, (w.name || w.id) + ' (' + (w.utilization_pct || 40) + '% full)'];}), rec && rec.recommendation ? rec.recommendation.warehouse.choice : (warehouses[0] ? (warehouses[0].id || warehouses[0].name) : 'WH-1'))}</select>
              </div>

              <div class="alloc-field">
                <div class="alloc-field-head">
                  <span>6. Outbound Route</span>
                  <div class="pop-wrap" data-pop="ar">
                    <button class="why-btn ${window.ACTIVE_WHY_POP === 'ar' ? 'active' : ''}" data-a="togglePop" data-i="ar">Why?</button>
                    <div class="pop-box pop-up ${window.ACTIVE_WHY_POP === 'ar' ? 'show' : ''}">
                      <h5><span>Dispatch Route</span><button class="pop-close" data-a="closeWhyPop" aria-label="Close">${iconSvg("x", 12)}</button></h5>
                      <div class="factor-row"><span>Fastest available inland corridor</span></div>
                    </div>
                  </div>
                </div>
                <select class="ticket-select" id="ar">${opt(DEST.map(function(d){return [d, d];}), rec && rec.recommendation ? rec.recommendation.dispatch.choice : DEST[0])}</select>
              </div>
            </div>

            <div style="margin-top:16px">
              <button class="btn btn-primary" style="width:100%" data-a="approveAlloc" data-i="${esc(targetShip.name || targetShip.n)}">
                ${iconSvg("check", 16)} <span>Approve Allocation Plan</span>
              </button>
            </div>
          </div>
        ` : `
          <div class="panel-light" style="text-align:center;padding:32px 20px">
            <p style="color:var(--text-secondary);margin:0">Select a waiting vessel on the left to review and approve its berth assignment.</p>
          </div>
        `}
      </div>
    </div>
  </div>`;
};

// 4. ===== Equipment (Vehicles, Drivers, Cranes, Maintenance Tabs) =====
V.equipment = function() {
  var craneStats = Selectors.getCraneStats();
  var vehStats = Selectors.getVehicleStats();
  var cranes = craneStats.list;
  var vehicles = vehStats.list;
  var drivers = D.drivers || [];
  var maint = Selectors.getMaintenanceTickets();
  var tab = ACTIVE_TAB || "vehicles";

  var activeVehicles = vehStats.active;
  var lowFuelVehicles = vehStats.lowFuel;
  var maintCranes = cranes.filter(function(c) { return c.status === "Maintenance" || c.health < 70; });

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Equipment &amp; Fleet</h2>
        <p>${vehicles.length} haulers · ${cranes.length} cranes · ${drivers.length} drivers</p>
      </div>
    </div>

    <!-- Summary Chips -->
    <div class="summary-chips">
      <span class="summary-chip">
        <span class="badge-tag ${lowFuelVehicles.length ? 'wa' : 'ok'}">${lowFuelVehicles.length}</span>
        <span>${lowFuelVehicles.length === 1 ? 'truck needs fuel' : 'trucks need fuel'}</span>
      </span>
      <span class="summary-chip">
        <span class="badge-tag ${maintCranes.length ? 'bd' : 'ok'}">${maintCranes.length}</span>
        <span>${maintCranes.length === 1 ? 'crane needs attention' : 'cranes need attention'}</span>
      </span>
      <span class="summary-chip">
        <span class="badge-tag ${maint.length ? 'wa' : 'ok'}">${maint.length}</span>
        <span>open maintenance ${maint.length === 1 ? 'ticket' : 'tickets'}</span>
      </span>
    </div>

    <!-- Tabs Header -->
    <div style="display:flex;gap:6px;margin-bottom:12px;border-bottom:1px solid var(--border-subtle);padding-bottom:8px;overflow-x:auto">
      <button class="btn ${tab === 'vehicles' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="vehicles">Trucks (${vehicles.length})</button>
      <button class="btn ${tab === 'cranes' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="cranes">Cranes (${cranes.length})</button>
      <button class="btn ${tab === 'drivers' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="drivers">Drivers (${drivers.length})</button>
      <button class="btn ${tab === 'maint' ? 'btn-primary' : 'btn-secondary'} sm" data-a="switchTab" data-i="maint">Maintenance (${maint.length})</button>
    </div>

    <!-- Active Tab Table -->
    <div class="panel-light" style="padding:0;overflow-x:auto">
      ${tab === 'vehicles' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Truck</th>
              <th>Status</th>
              <th>Fuel Level</th>
              <th>Engine Health</th>
              <th class="num">Distance</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${vehicles.map(function(v) {
              return `<tr>
                <td><b>Truck ${esc(v.id)}</b></td>
                <td><span class="badge-tag ${cls(v.status)}">${esc(v.status)}</span></td>
                <td style="width:150px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${Math.round(v.fuel_pct)}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(v.fuel_pct)}" style="width:${v.fuel_pct}%"></div></div>
                </td>
                <td style="width:150px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${Math.round(v.health_pct)}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(v.health_pct)}" style="width:${v.health_pct}%"></div></div>
                </td>
                <td class="num">${(v.distance_km || 0).toFixed(1)} km</td>
                <td>
                  <div style="display:flex;gap:6px;align-items:center">
                    <button class="btn btn-secondary sm" data-a="rf" data-i="${esc(v.id)}">Refuel</button>
                    <details class="action-menu">
                      <summary class="btn btn-secondary sm">⋯</summary>
                      <div class="action-menu-list">
                        <button class="btn btn-secondary sm" style="width:100%" data-a="tt" data-i="${esc(v.id)}">${v.status === 'Maintenance' ? 'Return to Idle' : 'Send to Service'}</button>
                      </div>
                    </details>
                  </div>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : tab === 'cranes' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Crane</th>
              <th>Status</th>
              <th>Mechanical Health</th>
              <th>Utilization</th>
              <th class="num">Berth Distance</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${cranes.map(function(c) {
              return `<tr>
                <td><b>Crane ${esc(c.id)}</b></td>
                <td><span class="badge-tag ${cls(c.status)}">${esc(c.status)}</span></td>
                <td style="width:160px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${c.health}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ${lv(c.health)}" style="width:${c.health}%"></div></div>
                </td>
                <td style="width:160px">
                  <div style="font-size:12px;margin-bottom:3px;font-family:var(--font-mono)">${c.utilization}%</div>
                  <div class="stat-bar"><div class="stat-bar-fill ok" style="width:${c.utilization}%"></div></div>
                </td>
                <td class="num">${c.distance_m || 10} m</td>
                <td>
                  <button class="btn btn-secondary sm" data-a="tc" data-i="${esc(c.id)}">
                    ${c.status === 'Maintenance' ? 'Return to Idle' : 'Send to Service'}
                  </button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : tab === 'drivers' ? `
        <table class="port-table">
          <thead>
            <tr>
              <th>Driver Name</th>
              <th>Duty Status</th>
              <th>Shift Hours</th>
              <th>Completed Trips</th>
              <th>Assigned Vehicle</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${drivers.map(function(d) {
              var dutyStatus = d.duty || d.status || 'Available';
              return `<tr>
                <td><b>${esc(d.name)}</b></td>
                <td><span class="badge-tag ${cls(dutyStatus)}">${esc(dutyStatus)}</span></td>
                <td style="font-family:var(--font-mono)">${(d.hours_worked || d.hours_today || 4).toFixed(1)} hrs</td>
                <td style="font-family:var(--font-mono)">${d.trips || d.trips_today || 6}</td>
                <td><b style="font-family:var(--font-mono)">${esc(d.current_vehicle || '-')}</b></td>
                <td>
                  <button class="btn btn-secondary sm" data-a="td" data-i="${esc(d.id)}">
                    ${dutyStatus === 'Available' ? 'Set Off Duty' : 'Set Available'}
                  </button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      ` : `
        <table class="port-table">
          <thead>
            <tr>
              <th>Ticket ID</th>
              <th>Asset</th>
              <th>Type</th>
              <th>Work Order</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${maint.map(function(m) {
              var assetId = m.asset_id || m.asset || "—";
              var assetLabel = assetId.indexOf("QC") === 0 ? assetId + " (Quay Crane)" : (assetId.indexOf("TRK") === 0 ? assetId + " (Haul Truck)" : assetId);
              var isOpen = m.status ? m.status === 'Open' : !m.done;
              return `<tr>
                <td style="font-family:var(--font-mono)">#${esc(m.id)}</td>
                <td><b>${esc(assetLabel)}</b></td>
                <td>${esc(m.type || "Scheduled / Fault")}</td>
                <td>${esc(m.task || m.work || m.description || "—")}</td>
                <td><span class="badge-tag ${isOpen ? 'bd' : 'ok'}">${isOpen ? 'Open' : 'Resolved'}</span></td>
                <td>
                  ${isOpen ? `<button class="btn btn-primary sm" data-a="rm" data-i="${esc(m.id)}">Resolve</button>` : '<span style="color:var(--text-light-mu)">Resolved</span>'}
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      `}
    </div>
  </div>`;
};

// 5. ===== Yard & Cargo (Compact Stage Bar + Vessel-Grouped Table) =====
V.yard = function() {
  var berths = D.berths || [];
  var conts = (D.conts || []).filter(function(c) { return c.direction !== 'export'; });
  var stageLabels = ["Waiting", "Allocated", "At dock", "In transit", "Delivered"];
  var stageCounts = [0, 0, 0, 0, 0];
  conts.forEach(function(c) {
    var st = c.s !== undefined ? c.s : c.stage;
    if (st >= 0 && st <= 4) stageCounts[st]++;
  });

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Yard &amp; Cargo</h2>
        <p>Track container progress from vessel discharge to final delivery.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input id="q" class="form-input" style="width:240px" placeholder="Search ID, Bill of lading, Booking no., vessel..." oninput="board(this.value)">
        <button class="btn btn-primary sm" data-a="openContainerDrawer">
          ${iconSvg("container", 14)} <span>Add Container</span>
        </button>
      </div>
    </div>

    <!-- Compact 5-Stage Bar -->
    <div class="pipeline-bar">
      ${stageLabels.map(function(lbl, idx) {
        return `<div class="pipeline-step-card">
          <span class="pipeline-step-count">${stageCounts[idx]}</span>
          <span class="pipeline-step-label">${idx + 1}. ${lbl}</span>
          <span class="pipeline-step-sub">containers</span>
        </div>`;
      }).join("")}
    </div>

    <!-- Small Quick Dock Target Chips -->
    <div class="summary-chips">
      <span style="font-size:12.5px;font-weight:600;color:var(--text-secondary);align-self:center">Dock berths:</span>
      ${berths.map(function(b) {
        var isFree = b.status === "Vacant";
        return `<span class="summary-chip"><b style="font-family:var(--font-mono)">${esc(b.id)}</b> <span class="badge-tag ${isFree ? 'ok' : ''}">${esc(b.status)}</span></span>`;
      }).join("")}
    </div>

    <!-- Vessel-Grouped Table -->
    <div class="panel-light" style="padding:0;overflow-x:auto" id="brd"></div>
  </div>`;
};

// Board render function for Yard & Cargo
function board(q) {
  q = (q || "").toLowerCase();
  var all = (D.conts || []).filter(function(c) { return c.direction !== 'export'; });
  var L = all.filter(function(c) {
    var id = c.id || "";
    var bl = c.bl || c.bill_of_lading || "";
    var bk = c.bk || c.booking_no || "";
    var sh = c.ship || c.ship_id || "";
    return !q || (id + bl + bk + sh).toLowerCase().indexOf(q) > -1;
  });

  var brd = $("#brd");
  if (!brd) return;

  var groups = {};
  L.forEach(function(c) {
    var st = c.s !== undefined ? c.s : c.stage;
    var sh = c.ship || c.ship_id || "Unassigned";
    var key = sh + "__" + st;
    if (!groups[key]) groups[key] = { ship: sh, stage: st, items: [] };
    groups[key].items.push(c);
  });

  var rows = Object.keys(groups).map(function(k) { return groups[k]; }).sort(function(a, b) {
    return a.stage - b.stage;
  });

  if (!rows.length) {
    brd.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-muted)">No containers match your filter.</div>`;
    return;
  }

  brd.innerHTML = `<table class="port-table">
    <thead>
      <tr>
        <th>Vessel</th>
        <th>Stage</th>
        <th class="num">Containers <span title="TEU (20-ft container units)">(?)</span></th>
        <th>Cargo</th>
        <th>Action</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(function(g) {
        var idsStr = g.items.map(function(c) { return c.id; }).join(",");
        var expKey = g.ship + "_" + g.stage;
        var isExpanded = !!EXPANDED_GROUPS[expKey];
        var stageName = STG[g.stage] || ("Stage " + (g.stage + 1));
        var stCls = g.stage === 4 ? "ok" : (g.stage === 0 ? "wa" : "live");
        return `<tr>
          <td>
            <b>${esc(g.ship)}</b>
            <button type="button" class="btn btn-tertiary sm" style="margin-left:6px" data-a="toggleGroup" data-i="${esc(expKey)}">${isExpanded ? "Hide IDs" : "Show IDs"}</button>
            ${isExpanded ? `
              <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">
                ${g.items.map(function(c) {
                  return `<span class="summary-chip" style="font-size:12px"><b>${esc(c.id)}</b> · Bill of lading: ${esc(c.bill_of_lading || c.bl || '—')} · Booking no.: ${esc(c.booking_no || c.bk || '—')}</span>`;
                }).join("")}
              </div>
            ` : ''}
          </td>
          <td><span class="badge-tag ${stCls}">${esc(stageName)}</span> <span class="badge-tag">Import</span></td>
          <td class="num">${g.items.length} containers</td>
          <td>${esc((g.items[0] && g.items[0].cargo_type) || "General")}</td>
          <td>
            ${g.stage < 4 ? `<button class="btn btn-primary sm" data-a="moveGroup" data-i="${esc(idsStr)}" data-t="${g.stage + 1}">Move to next stage</button>` : `<span class="badge-tag ok">Delivered</span>`}
          </td>
        </tr>`;
      }).join("")}
    </tbody>
  </table>`;
}

// Drag & Drop Gestures & Settle Animation
function bindDragAndDrop() {
  var cards = document.querySelectorAll('.cargo-group-card, .cargo-single-card');
  var lanes = document.querySelectorAll('.stage-lane');
  var berths = document.querySelectorAll('.berth-drop-target.highlight');

  cards.forEach(function(card) {
    card.ondragstart = function(e) {
      IS_DRAGGING = true;
      card.classList.add('dragging');
      var ids = card.getAttribute('data-ids') || card.getAttribute('data-id');
      var stage = parseInt(card.getAttribute('data-stage'), 10);
      var shipName = card.getAttribute('data-ship') || '';
      e.dataTransfer.setData('text/plain', JSON.stringify({ ids: ids, fromStage: stage, ship: shipName }));
    };

    card.ondragend = function() {
      IS_DRAGGING = false;
      card.classList.remove('dragging');
      document.querySelectorAll('.stage-lane.drag-over').forEach(function(l) { l.classList.remove('drag-over'); });
      if (PENDING_DIFF) {
        PENDING_DIFF = false;
        applyLiveUpdate();
      }
    };
  });

  lanes.forEach(function(lane) {
    lane.ondragover = function(e) {
      e.preventDefault();
      lane.classList.add('drag-over');
    };
    lane.ondragleave = function() {
      lane.classList.remove('drag-over');
    };
    lane.ondrop = async function(e) {
      e.preventDefault();
      lane.classList.remove('drag-over');
      var targetStage = parseInt(lane.getAttribute('data-stage'), 10);
      var raw = e.dataTransfer.getData('text/plain');
      if (!raw) return;

      try {
        var data = JSON.parse(raw);
        var ids = data.ids.split(',');
        var fromStage = data.fromStage;

        // Validation: single-stage forward only
        if (targetStage !== fromStage + 1) {
          toast("Containers may only advance forward by one stage (" + fromStage + " → " + (fromStage + 1) + ")");
          return;
        }

        // Execute container stage progression
        await API.post('/api/containers/move', { ids: ids, toStage: targetStage });
        toast("Advanced " + ids.length + " containers to stage " + (targetStage + 1));
        await refresh();
        applyLiveUpdate();
      } catch(err) {
        if (err.needsAllocation) {
          ACT.quickAlloc(err.shipId);
        } else {
          toast(err.message || "Failed to move containers");
        }
      }
    };
  });

  berths.forEach(function(target) {
    target.ondragover = function(e) {
      e.preventDefault();
      target.style.borderColor = "var(--signal-orange)";
    };
    target.ondragleave = function() {
      target.style.borderColor = "";
    };
    target.ondrop = async function(e) {
      e.preventDefault();
      target.style.borderColor = "";
      var raw = e.dataTransfer.getData('text/plain');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (data.ship) {
        ACT.quickAlloc(data.ship);
      }
    };
  });
}

// 6. ===== Dispatch & Warehouses (Yard Blocks & Airport Board) =====
V.dispatch = function() {
  var whStats = Selectors.getWarehouseStats();
  var wh = whStats.list;
  var disp = D.disp || D.dispatches || [];
  var activeDisp = disp.filter(function(d) { return d.status !== "Delivered"; });
  var completedDisp = disp.filter(function(d) { return d.status === "Delivered"; });

  function nextDispatchBtn(d) {
    if (d.status === "Planned" || d.status === "Scheduled" || d.status === "Delayed") {
      return `<button type="button" class="btn btn-secondary sm" data-a="advanceDispatch" data-i="${esc(d.id)}">Start loading</button>`;
    }
    if (d.status === "Loading") {
      return `<button type="button" class="btn btn-primary sm" data-a="advanceDispatch" data-i="${esc(d.id)}">Mark en route</button>`;
    }
    if (d.status === "En Route" || d.status === "Departed") {
      return `<button type="button" class="btn btn-primary sm" data-a="advanceDispatch" data-i="${esc(d.id)}">Mark delivered</button>`;
    }
    return `<span class="badge-tag ok">Delivered</span>`;
  }

  return `<div class="zone-light">
    <div class="page-header">
      <div class="page-summary">
        <h2>Yard Blocks & Intermodal Dispatch</h2>
        <p>Click any storage block to inspect contents, dispatch cargo, or transfer units</p>
      </div>
      <button class="btn btn-primary sm" data-a="openDispatchModal">
        ${iconSvg("dispatch", 14)} <span>Schedule Dispatch</span>
      </button>
    </div>

    <div class="grid-12">
      <!-- Yard Blocks Schematic -->
      <div class="col-6">
        <div class="panel-light">
          <div class="panel-header">
            <h3>${iconSvg("warehouse", 16)} <span>Yard Storage Blocks (Capacity Units)</span></h3>
            <span class="subtitle">${wh.length} Active Storage Zones</span>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:12px">
            ${wh.map(function(w) {
              var cap = w.capacity_units;
              var used = w.used_units;
              var util = w.utilization_pct;
              var isNearCap = util >= 80;

              return `<button type="button" data-a="openWarehouseDetail" data-i="${esc(w.id)}" style="text-align:left;cursor:pointer;background:var(--surface-subtle);border:1px solid ${isNearCap ? 'var(--status-danger)' : 'var(--border-subtle)'};border-radius:var(--radius-md);padding:14px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px">
                  <b style="font-family:var(--font-heading);font-size:14.5px;font-weight:600;color:var(--text-primary)">${esc(w.name || w.id)}</b>
                  <span class="badge-tag ${isNearCap ? 'bd' : (util > 50 ? 'wa' : 'ok')}">${util}% Full</span>
                </div>
                <div class="stat-bar" style="margin-bottom:8px">
                  <div class="stat-bar-fill ${isNearCap ? 'bd' : (util > 50 ? 'wa' : 'ok')}" style="width:${util}%"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-secondary)">
                  <span>Capacity: <b style="font-family:var(--font-mono)">${used} / ${cap} units</b></span>
                  <span style="color:var(--accent);font-size:11.5px;font-weight:600">Inspect</span>
                </div>
                ${isNearCap ? `<div style="margin-top:6px;font-size:11.5px;color:var(--status-danger);font-weight:600;display:flex;align-items:center;gap:4px">${iconSvg("alertTriangle", 13)} <span>Storage threshold warning (80%+)</span></div>` : ''}
              </button>`;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Airport-Style Intermodal Departure Board -->
      <div class="col-6">
        <div class="panel-light" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px;background:var(--surface-subtle);color:var(--text-primary);border-bottom:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <h3 style="font-family:var(--font-heading);font-size:14.5px;font-weight:600;display:flex;align-items:center;gap:6px;margin:0">
              ${iconSvg("clock", 16)} <span>Outbound Departure Board</span>
            </h3>
            <span class="badge-tag ok">Intermodal Live</span>
          </div>

          ${activeDisp.length ? `
            <div style="overflow-x:auto">
              <table class="port-table" style="font-family:var(--font-mono)">
              <thead>
                <tr>
                  <th>Plan ID</th>
                  <th>Destination</th>
                  <th>Units</th>
                  <th>Departs</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${activeDisp.map(function(d) {
                  var sCls = (d.status === "En Route" || d.status === "Departed") ? "ok" : (d.status === "Delayed" ? "bd" : "wa");
                  return `<tr>
                    <td><b>#${esc(d.id)}</b></td>
                    <td>${esc(d.destination)} <span class="badge-tag">Import</span></td>
                    <td>${d.container_count != null ? d.container_count : (d.n != null ? d.n : 0)}</td>
                    <td>${esc(d.departs_at || "18:00")}</td>
                    <td><span class="badge-tag ${sCls}">${esc(d.status)}</span></td>
                    <td>${nextDispatchBtn(d)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
            </div>
          ` : `<div style="padding:16px">${emptyRecoveryBar("No active outbound dispatches. Schedule a dispatch from a warehouse block or reset demo data.")}</div>`}

          ${completedDisp.length ? `
            <details style="padding:10px 16px;border-top:1px solid var(--border-subtle)">
              <summary style="cursor:pointer;font-size:12px;font-weight:600;color:var(--text-secondary)">Completed (${completedDisp.length} delivered)</summary>
              <table class="port-table" style="font-family:var(--font-mono);margin-top:8px">
                <tbody>
                  ${completedDisp.map(function(d) {
                    return `<tr>
                      <td><b>#${esc(d.id)}</b></td>
                      <td>${esc(d.destination)}</td>
                      <td>${d.container_count != null ? d.container_count : 0}</td>
                      <td><span class="badge-tag ok">Delivered</span></td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </details>
          ` : ''}
        </div>
      </div>
    </div>
  </div>`;
};

// 7. ===== Digital Twin Shell (Next-Gen 3D Maritime Command Center) =====
V.twin = function() {
  var vm = (typeof getTwinViewModel === "function")
    ? getTwinViewModel({ ships: D.ships, berths: D.berths, cranes: D.cranes, vehicles: D.vehicles, conts: D.conts })
    : {
        docked: (D.ships || []).filter(function(s) { return s.status === "Docked"; }).length,
        waiting: waiting().length,
        berthsUsed: (D.berths || []).filter(function(b) { return b.status === "Occupied"; }).length,
        berthsTotal: (D.berths || []).length,
        cranesActive: (D.cranes || []).filter(function(c) { return c.status === "Active"; }).length,
        cranesTotal: (D.cranes || []).length,
        trucksIdle: (D.vehicles || []).filter(function(v) { return v.status === "Idle" || v.status === "Loading" || v.status === "Available"; }).length,
        containers: (D.conts || []).length
      };
  var syncInfo = (typeof getLiveSyncStatus === "function")
    ? getLiveSyncStatus(window.TWIN_LAST_SYNC_MS || Date.now(), Date.now())
    : { label: "Live Sync", cls: "badge-tag ok" };

  return `<div class="zone-light" style="padding:16px;display:flex;flex-direction:column;min-height:calc(100vh - 100px);height:auto">
    <!-- Tidy Toolbar -->
    <div class="twin-toolbar">
      <div>
        <h2 style="font-size:20px;margin:0">3D Digital Twin</h2>
        <p style="font-size:13px;color:var(--text-secondary);margin:2px 0 0">Live spatial view of berths, cranes, trucks, and containers.</p>
      </div>
      <div class="twin-kpis-inline">
        <span class="summary-chip" id="twin-chip-docked"><b>${vm.docked}</b> docked · <b>${vm.waiting}</b> waiting</span>
        <span class="summary-chip" id="twin-chip-berths"><b>${vm.berthsUsed}/${vm.berthsTotal}</b> berths</span>
        <span class="summary-chip" id="twin-chip-cranes"><b>${vm.cranesActive}/${vm.cranesTotal}</b> cranes</span>
        <span class="summary-chip" id="twin-chip-trucks"><b>${vm.trucksIdle}</b> trucks idle</span>
        <span class="summary-chip" id="twin-chip-containers"><b>${vm.containers}</b> containers</span>
      </div>
      <div style="display:flex;gap:8px">
        <a href="#allocation" class="btn btn-secondary sm">${iconSvg("bolt", 14)} <span>Allocation Desk</span></a>
      </div>
    </div>

    <!-- Main 3D Viewport & Collapsible Side Panel -->
    <div style="display:flex;gap:12px;align-items:stretch;flex-wrap:wrap">
      <div style="flex:1;display:flex;flex-direction:column;min-width:300px">
        <div class="panel-light" style="padding:0;display:flex;flex-direction:column">
          <div id="tw" style="width:100%;height:clamp(420px, 60vh, 720px);min-height:420px;background:#0F172A;position:relative"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-top:1px solid var(--border-subtle);font-size:12px;color:var(--text-secondary)">
            <span>Left click: Rotate · Scroll: Zoom · Right click: Pan · Click any object to inspect</span>
            <span id="twin-live-sync-badge" class="${syncInfo.cls}">${syncInfo.label}</span>
          </div>
        </div>
      </div>

      <details class="twin-side-details" style="width:320px;overflow-y:auto" open>
        <summary>What-If &amp; AI Controls</summary>
        <div style="margin-top:12px">
          <div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;margin-bottom:12px">
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="crane_down">Crane Fault</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="peak_surge">Peak Surge</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="monsoon">Monsoon</button>
            <button class="btn btn-secondary sm" data-a="twinPreset" data-i="fuel_cut">Fuel Cut</button>
          </div>

          <div style="border-top:1px solid var(--border-subtle);padding-top:10px;margin-bottom:8px">
            <label style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;margin-bottom:4px">
              <span>Extra Cranes Offline: <b id="v1">0</b></span>
            </label>
            <input type="range" id="r1" min="0" max="4" value="${SC.cd}" style="width:100%" oninput="if(typeof scen==='function')scen()">
          </div>

          <div style="margin-bottom:10px">
            <label style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;margin-bottom:4px">
              <span>Extra Ships Inbound: <b id="v2">0</b></span>
            </label>
            <input type="range" id="r2" min="0" max="4" value="${SC.xs}" style="width:100%" oninput="if(typeof scen==='function')scen()">
          </div>

          <button class="btn btn-primary sm" id="run" data-a="runScen" style="width:100%;margin-bottom:8px">Run Simulation Scenario</button>

          <div id="out" style="background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-sm);padding:8px 10px;font-size:11.5px;color:var(--text-secondary);margin-bottom:12px">
            Adjust sliders or select a preset to evaluate turnaround impact.
          </div>
        </div>

        <!-- AI Assistant Quick Prompts -->
        <div class="panel-light" style="padding:14px">
          <div class="panel-header" style="margin-bottom:8px">
            <h3 style="font-size:13.5px;display:flex;align-items:center;gap:6px">${iconSvg("bot", 15)} <span>Operations AI Assistant</span></h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px;gap:6px" data-a="askChip" data-i="Which berth is available for the next incoming ship?">
              ${iconSvg("message", 13)} <span>Which berth is available for next ship?</span>
            </button>
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px;gap:6px" data-a="askChip" data-i="Are there any delayed vessels or bottlenecks?">
              ${iconSvg("message", 13)} <span>Any delayed vessels or bottlenecks?</span>
            </button>
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px;gap:6px" data-a="askChip" data-i="What is the current yard warehouse utilization?">
              ${iconSvg("message", 13)} <span>What is warehouse utilization?</span>
            </button>
            <button class="btn btn-secondary sm" style="text-align:left;justify-content:flex-start;font-size:11px;padding:6px 8px;gap:6px" data-a="askChip" data-i="Which crane has highest workload?">
              ${iconSvg("message", 13)} <span>Which crane has highest workload?</span>
            </button>
          </div>
        </div>
      </details>
    </div>
    <div id="twin-scenario-panel-host" style="width:100%"></div>
  </div>`;
};

// 8. ===== Insights (Editorial Layout, Impact Scoreboard, Forecasts) =====
V.insights = function() {
  var imp = D.impact || {
    avgTurnaround: 6.2,
    rows: [
      { metric: "Vessel turnaround", manual: "11.5 min", portSync: "6.2 min", change: "-5.3 min", improvementPct: 46 },
      { metric: "Crane idle time", manual: "34.0%", portSync: "25.0%", change: "-9.0%", improvementPct: 26 },
      { metric: "Yard dwell time", manual: "9.2 hrs", portSync: "5.6 hrs", change: "-3.6 hrs", improvementPct: 39 },
      { metric: "Terminal fuel cost", manual: "₹1.84 Lakh", portSync: "₹1.41 Lakh", change: "-₹0.43 Lakh", improvementPct: 23 },
      { metric: "Direct CO2 emissions", manual: "12.6 tonnes", portSync: "5.8 tonnes", change: "-6.8 tonnes", improvementPct: 54 }
    ]
  };

  var fcast = D.forecast || {
    arrivalsForecast: { intervals: [] },
    predictiveMaintenance: { assets: [] }
  };

  return `<div class="zone-light">
    <!-- State Header -->
    <div class="page-header">
      <div class="page-summary">
        <h2>Impact Scoreboard & Strategic Analytics</h2>
        <p>Measured operational improvements vs legacy Terminal Operating Systems (TOS)</p>
      </div>
    </div>

    <!-- Hero Scoreboard -->
    <div class="panel-light" style="margin-bottom:16px">
      <div style="font-size:12px;color:var(--accent);font-weight:600;margin-bottom:6px">Operational Summary</div>
      <h3 style="font-family:var(--font-heading);font-size:22px;font-weight:600;margin-bottom:8px;color:var(--text-primary)">
        Turnaround 11.5 min → 6.2 min <span class="badge-tag ok" style="margin-left:8px">-46% faster</span>
      </h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:16px;margin-top:16px;border-top:1px solid var(--border-subtle);padding-top:16px">
        <div>
          <div style="font-size:12px;color:var(--text-secondary)">CO2 Avoided Daily</div>
          <div style="font-family:var(--font-mono);font-size:22px;font-weight:600;color:var(--status-ok)">6.8 Tonnes</div>
          <div style="font-size:11.5px;color:var(--text-muted)">Through reduced vessel idling &amp; crane coordination</div>
        </div>
        <div>
          <div style="font-size:12px;color:var(--text-secondary)">Estimated Daily Savings</div>
          <div style="font-family:var(--font-mono);font-size:22px;font-weight:600;color:var(--status-warning-dark)">₹3,84,000 / Day</div>
          <div style="font-size:11.5px;color:var(--text-muted)">Calculated on diesel fuel, crane electricity &amp; demurrage</div>
        </div>
        <div>
          <div style="font-size:12px;color:var(--text-secondary)">Berth Window Compliance</div>
          <div style="font-family:var(--font-mono);font-size:22px;font-weight:600;color:var(--accent)">94.2%</div>
          <div style="font-size:11.5px;color:var(--text-muted)">Vessels clearing dock within 5 to 7 min target</div>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);margin-top:12px;border-top:1px dashed var(--border-subtle);padding-top:8px">
        * Baseline values derived from historical terminal benchmarks at JNPT Nhava Sheva container terminal.
      </div>
    </div>

    <!-- Two Columns: Comparative Matrix & Predictive Maintenance -->
    <div class="grid-12">
      <!-- Comparative Matrix -->
      <div class="col-7">
        <div class="panel-light" style="padding:0;overflow-x:auto">
          <div style="padding:12px 16px;background:var(--surface-subtle);border-bottom:1px solid var(--border-subtle)">
            <h3 style="font-size:14.5px;font-weight:600;margin:0">PortSync vs Manual TOS</h3>
          </div>
          <table class="port-table">
            <thead>
              <tr>
                <th>Operational Metric</th>
                <th>Manual TOS</th>
                <th>PortSync</th>
                <th>Improvement</th>
              </tr>
            </thead>
            <tbody>
              ${(imp.rows || []).map(function(r) {
                return `<tr>
                  <td><b>${esc(r.metric)}</b></td>
                  <td style="color:var(--text-light-sec)">${esc(r.manual)}</td>
                  <td><b style="color:var(--status-ok-dark);font-family:var(--font-mono)">${esc(r.portSync)}</b></td>
                  <td><span class="badge-tag ok">${esc(r.change)}</span></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Predictive Maintenance & Arrivals Forecast -->
      <div class="col-5">
        <div class="panel-light">
          <div class="panel-header">
            <h3><span>2-Hour Arrivals Forecast</span></h3>
            <span class="badge-tag ok">Moving Average Model</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">
            ${(fcast.arrivalsForecast && fcast.arrivalsForecast.intervals || []).map(function(w) {
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:var(--surface-raised);border-radius:var(--radius-sm)">
                <span style="font-size:12.5px;color:var(--text-light-pri)">${esc(w.interval)}</span>
                <span style="font-family:var(--font-mono);font-size:12.5px;font-weight:700;color:var(--status-ok-dark)">${w.expectedVessels} vessels (~${w.estimatedContainerVolume} conts)</span>
              </div>`;
            }).join("")}
          </div>

          <div class="panel-header">
            <h3><span>Asset Predictive Wear Ranking</span></h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${(fcast.predictiveMaintenance && fcast.predictiveMaintenance.assets || []).slice(0, 3).map(function(a) {
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-left:3px solid ${a.riskLevel === 'high' ? 'var(--status-danger)' : 'var(--status-warning)'};background:var(--surface-raised);border-radius:var(--radius-sm)">
                <div>
                  <b style="font-size:12.5px">${esc(a.id)} (${esc(a.type)})</b>
                  <div style="font-size:11px;color:var(--text-light-sec)">${esc(a.recommendation)}</div>
                </div>
                <span class="badge-tag ${a.riskLevel === 'high' ? 'bd' : 'wa'}">Risk ${a.riskScore}%</span>
              </div>`;
            }).join("")}
          </div>
        </div>
      </div>
    </div>
  </div>`;
};

// 9. ===== Driver Console (Dedicated Operator Mobile / In-Cab Dashboard) =====
V.driver = function() {
  var drivers = D.drivers || [];
  var trucks = D.vehicles || D.trucks || [];
  var conts = (D.conts || []).filter(function(c) { return c.direction !== 'export'; });

  var authUser = window.AUTH_USER || null;
  var isAuth = !!(window.AUTH_TOKEN && authUser);
  var isDriverUser = isAuth && authUser.role === "truck_driver";
  var isAdminUser = isAuth && (authUser.role === "admin" || authUser.role === "super_admin");
  var canClaimContainers = isDriverUser || isAdminUser;

  var activeDriverName = isDriverUser
    ? authUser.full_name
    : (window.ACTIVE_DRIVER_NAME || (drivers[0] && drivers[0].name) || "Ravi Patil");
  window.ACTIVE_DRIVER_NAME = activeDriverName;

  var driver = drivers.find(function(d) {
    return d.name.toLowerCase() === String(activeDriverName || "").toLowerCase() || String(d.id) === String(activeDriverName);
  }) || (isDriverUser ? {
    name: authUser.full_name,
    duty: "Available",
    hours_today: 0,
    trips: 0,
    skill: 0.9
  } : (drivers[0] || {
    name: "Ravi Patil",
    duty: "Available",
    hours_today: 4.5,
    trips: 12,
    skill: 0.88
  }));

  // Find linked or active truck
  var driverIndex = Math.max(0, drivers.indexOf(driver));
  var truck = trucks[driverIndex % Math.max(1, trucks.length)] || trucks[0] || {
    id: "TRK-101",
    fuel_pct: 82,
    health_pct: 95,
    status: "Moving",
    distance_km: 18.4,
    fuel_used_l: 27.6
  };

  // Active container missions claimed by this driver ONLY (never show unclaimed/seeded containers)
  var claimedByThisDriver = conts.filter(function(c) {
    if (c.direction === "export" || (c.stage !== 2 && c.stage !== 3)) return false;
    if (driver.id && c.assigned_driver_id && String(c.assigned_driver_id) === String(driver.id)) return true;
    return !!(c.assigned_driver_name && c.assigned_driver_name.toLowerCase() === String(driver.name || "").toLowerCase());
  });

  if (claimedByThisDriver.length === 0) {
    window.DRIVER_BATCH_TOTAL = 0;
  } else if (!window.DRIVER_BATCH_TOTAL || claimedByThisDriver.length > window.DRIVER_BATCH_TOTAL) {
    window.DRIVER_BATCH_TOTAL = claimedByThisDriver.length;
  }
  var batchTotal = window.DRIVER_BATCH_TOTAL || claimedByThisDriver.length;
  var batchDelivered = Math.max(0, batchTotal - claimedByThisDriver.length);

  if (!Array.isArray(window.DRIVER_MISSION_SELECTED_IDS)) {
    window.DRIVER_MISSION_SELECTED_IDS = [];
  }
  var claimedIdMap = {};
  claimedByThisDriver.forEach(function(c) { claimedIdMap[c.id] = true; });
  window.DRIVER_MISSION_SELECTED_IDS = window.DRIVER_MISSION_SELECTED_IDS.filter(function(id) { return !!claimedIdMap[id]; });
  var missionSelectedSet = {};
  window.DRIVER_MISSION_SELECTED_IDS.forEach(function(id) { missionSelectedSet[id] = true; });
  var missionSelectedCount = window.DRIVER_MISSION_SELECTED_IDS.length;

  // Available & eligible import missions waiting at quay/dock (stage 1, unassigned)
  var readyMissions = conts.filter(function(c) {
    return c.direction !== "export" && c.stage === 1 && !c.assigned_driver_name;
  });
  var eligibleIdMap = {};
  readyMissions.forEach(function(c) { eligibleIdMap[c.id] = true; });

  if (!Array.isArray(window.DRIVER_SELECTED_IDS)) {
    window.DRIVER_SELECTED_IDS = [];
  }
  if (!Array.isArray(window.DRIVER_LOST_SELECTION_IDS)) {
    window.DRIVER_LOST_SELECTION_IDS = [];
  }
  window.DRIVER_SELECTED_IDS = window.DRIVER_SELECTED_IDS.filter(function(id) {
    if (eligibleIdMap[id]) return true;
    if (window.DRIVER_LOST_SELECTION_IDS.indexOf(id) === -1) {
      window.DRIVER_LOST_SELECTION_IDS.push(id);
    }
    return false;
  });

  var selectedSet = {};
  window.DRIVER_SELECTED_IDS.forEach(function(id) { selectedSet[id] = true; });
  var selectedCount = window.DRIVER_SELECTED_IDS.length;
  var eligibleCount = readyMissions.length;
  var allSelected = eligibleCount > 0 && selectedCount === eligibleCount;
  var partiallySelected = selectedCount > 0 && selectedCount < eligibleCount;

  function renderQueueRow(c) {
    var isSel = !!selectedSet[c.id];
    return `<tr data-key="dq-${esc(c.id)}" class="${isSel ? 'driver-row-selected' : ''}">
      <td style="text-align:center">
        <input type="checkbox" class="driver-queue-chk driver-item-chk" data-a="driverToggleOne" value="${esc(c.id)}" aria-label="Select container ${esc(c.id)}" ${isSel ? 'checked' : ''}>
      </td>
      <td><b style="font-family:var(--font-mono)">${esc(c.id)}</b></td>
      <td>${esc(c.ship_id || 'Harbor Vessel')}</td>
      <td>${esc(c.cargo_type || 'General')}</td>
      <td><span class="badge-tag ${c.priority === 'High' ? 'bd' : 'ok'}">${esc(c.priority || 'Normal')}</span></td>
      <td>${esc(c.location || 'Dock side')}</td>
      <td>${esc(c.warehouse_id ? 'Block ' + c.warehouse_id : 'Yard Storage')}</td>
      <td>
        <button class="btn btn-primary sm" data-a="acceptMission" data-i="${esc(c.id)}">Claim &amp; Load</button>
      </td>
    </tr>`;
  }

  return `<div class="zone-dark">
    <!-- Driver Header & Identity Bar -->
    <div class="page-header">
      <div class="page-summary">
        <h2>In-Cab Terminal Tractor Console</h2>
        <p>Haulage dispatch, vehicle telemetry, and container manifest claiming.</p>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        ${isDriverUser ? `
          <span class="badge-tag ok" style="padding:6px 10px;display:inline-flex;align-items:center;gap:6px">
            ${iconSvg("driver", 13)} <span>Driver: ${esc(driver.name)} (${esc(driver.duty)})</span>
          </span>
        ` : `
          <label style="font-size:12.5px;color:var(--text-secondary);display:flex;align-items:center;gap:6px">
            <span>Active Driver:</span>
            <select id="driver-selector" style="background:var(--card-bg);border:1px solid var(--border-strong);color:var(--text-primary);padding:6px 10px;border-radius:var(--radius-md)" data-a="switchDriver">
              ${drivers.map(function(d) {
                return `<option value="${esc(d.name)}" ${d.name === driver.name ? 'selected' : ''}>${esc(d.name)} (${esc(d.duty)})</option>`;
              }).join("")}
            </select>
          </label>
        `}
        <button class="btn ${driver.duty === 'Available' ? 'btn-secondary' : 'btn-primary'} sm" data-a="td" data-i="${esc(driver.id || driver.name)}">
          ${driver.duty === 'Available' ? 'Set Off Duty' : 'Set Available'}
        </button>
        ${isAuth ? `
          <button type="button" class="btn btn-secondary sm" data-a="logout">${iconSvg("logOut", 13)} <span>Sign Out</span></button>
        ` : ''}
      </div>
    </div>

    ${!canClaimContainers ? `
      <div class="panel-dark" style="margin-bottom:16px;padding:12px 16px;border-left:4px solid var(--signal-orange);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:10px;font-size:13px;color:var(--text-dark-sec)">
          <span style="color:var(--signal-orange);display:inline-flex">${iconSvg("alertTriangle", 16)}</span>
          <span>${isAuth
            ? `Signed in as <b style="color:var(--text-primary)">${esc(authUser.full_name)}</b> (${esc(authUser.role)}). Container claiming requires a certified Truck Driver or Administrator account.`
            : 'Driver authentication required to claim containers from the Transfer Manifest Queue.'
          }</span>
        </div>
        <button type="button" class="btn btn-primary sm" data-a="goDriverLogin">
          ${isAuth ? 'Switch to Driver Account' : 'Sign In to Claim Cargo'}
        </button>
      </div>
    ` : ''}

    <!-- Active Mission Hero Card -->
    <div class="grid-12" style="margin-bottom:16px">
      <div class="col-8">
        <div class="panel-dark" style="border-left:4px solid var(--signal-orange);height:100%">
          <div class="panel-header">
            <h3>${iconSvg("truck", 18)} <span>Active Haulage Mission</span></h3>
            <div style="display:flex;align-items:center;gap:8px">
              ${claimedByThisDriver.length > 0 ? `<span class="badge-tag live">${batchDelivered} of ${batchTotal} delivered</span>` : ''}
              <span class="badge-tag ${claimedByThisDriver.length > 0 ? 'live' : 'ok'}">${claimedByThisDriver.length > 0 ? (claimedByThisDriver.length + ' Active') : 'Ready for Dispatch'}</span>
            </div>
          </div>

          ${claimedByThisDriver.length > 0 ? `
            <div style="background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md);padding:14px;margin-bottom:16px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
                <div style="font-size:12.5px;color:var(--text-secondary)">
                  <b>${claimedByThisDriver.length}</b> container(s) in current haul · <b>${batchDelivered} of ${batchTotal} delivered</b>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn btn-secondary sm" id="driver-mission-confirm-sel-btn" data-a="driverConfirmSelected" ${missionSelectedCount === 0 ? 'disabled title="Select at least one container"' : ''}>
                    Confirm selected (${missionSelectedCount})
                  </button>
                  <button type="button" class="btn btn-primary sm" id="driver-mission-confirm-all-btn" style="background:var(--status-ok)" data-a="driverConfirmAll" data-i="${esc(claimedByThisDriver.map(function(c) { return c.id; }).join(','))}">
                    ${iconSvg("check", 14)} <span>Confirm all (${claimedByThisDriver.length})</span>
                  </button>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;gap:8px">
                ${claimedByThisDriver.map(function(c) {
                  var isChk = !!missionSelectedSet[c.id];
                  var stageLabel = c.stage === 2 ? 'At quay' : 'In transit';
                  var stageCls = c.stage === 2 ? 'live' : 'ok';
                  var dropTarget = c.warehouse_id ? ('Yard Block ' + c.warehouse_id) : 'Storage Yard';
                  var rowAct = c.stage === 2 ? 'driverLoad' : 'driverDeliver';
                  return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;background:var(--card-bg);border:1px solid var(--border-subtle);border-radius:var(--radius-sm)" data-key="dm-${esc(c.id)}">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0">
                      <input type="checkbox" class="driver-mission-chk" data-a="driverMissionToggleOne" value="${esc(c.id)}" ${isChk ? 'checked' : ''} aria-label="Select ${esc(c.id)}">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                          <b style="font-family:var(--font-mono);color:var(--accent)">${esc(c.id)}</b>
                          <span class="badge-tag ${stageCls}">${stageLabel}</span>
                          <span class="badge-tag ${c.priority === 'High' ? 'bd' : 'ok'}">${esc(c.priority || 'Normal')}</span>
                        </div>
                        <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">
                          ${esc(c.ship_id || 'Harbor Vessel')} · ${esc(c.cargo_type || 'General')} · → ${esc(dropTarget)}
                        </div>
                      </div>
                    </div>
                    <button type="button" class="btn btn-primary sm" data-a="${rowAct}" data-i="${esc(c.id)}">Confirm</button>
                  </div>`;
                }).join('')}
              </div>
            </div>
          ` : `
            <div style="padding:28px 16px;text-align:center;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md);margin-bottom:16px">
              <div style="margin-bottom:10px;color:var(--accent);display:inline-flex;align-items:center;justify-content:center">${iconSvg("truck", 32)}</div>
              <h4 style="font-size:16px;font-weight:600;color:var(--text-primary);margin-bottom:6px">No active haul</h4>
              <p style="font-size:13px;color:var(--text-secondary);max-width:440px;margin:0 auto 16px">
                No active haul. Select containers below and click Claim &amp; Load.
              </p>
              ${readyMissions.length ? `
                <span class="badge-tag ok" style="padding:6px 14px;font-size:12px">${readyMissions.length} container(s) ready below</span>
              ` : `
                <span class="badge-tag ok">All quayside containers currently dispatched</span>
              `}
            </div>
          `}

          <!-- Safety & Yard Traffic Bulletin -->
          <div style="display:flex;gap:12px;align-items:center;background:var(--status-warning-bg);border:1px solid var(--status-warning-border);border-radius:var(--radius-sm);padding:10px 12px">
            <span style="color:var(--status-warning);display:inline-flex;align-items:center">${iconSvg("alertTriangle", 16)}</span>
            <div style="font-size:12px;color:var(--text-primary)">
              <b>Yard Speed Advisory:</b> Max 25 km/h on main spine roadway. Yield right-of-way to straddle carriers at Crossroad 4.
            </div>
          </div>
        </div>
      </div>

      <!-- Assigned Machine / Vehicle Telemetry -->
      <div class="col-4">
        <div class="panel-dark" style="height:100%">
          <div class="panel-header">
            <h3><span>Vehicle Telemetry</span></h3>
            <span class="badge-tag live">${esc(truck.id)}</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:14px">
            <!-- Fuel Gauge -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text-dark-sec)">Diesel Tank Level</span>
                <b style="font-family:var(--font-mono);color:${truck.fuel_pct < 35 ? 'var(--status-danger)' : 'var(--live-cyan)'}">${Math.round(truck.fuel_pct)}%</b>
              </div>
              <div class="gauge-bar">
                <div class="gauge-fill" style="width:${truck.fuel_pct}%;background:${truck.fuel_pct < 35 ? 'var(--status-danger)' : 'var(--live-cyan)'}"></div>
              </div>
              <div style="display:flex;justify-content:flex-end;margin-top:6px">
                <button class="btn btn-secondary sm" style="font-size:11px;padding:2px 8px" data-a="rf" data-i="${esc(truck.id)}">Refuel to 100%</button>
              </div>
            </div>

            <!-- Health Gauge -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text-dark-sec)">Engine & Hydraulics</span>
                <b style="font-family:var(--font-mono);color:var(--status-ok)">${Math.round(truck.health_pct)}% Health</b>
              </div>
              <div class="gauge-bar">
                <div class="gauge-fill" style="width:${truck.health_pct}%;background:var(--status-ok)"></div>
              </div>
            </div>

            <!-- Stats Table -->
            <div style="background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-sm);padding:10px;font-size:12px;display:flex;flex-direction:column;gap:6px">
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-secondary)">Shift Hours:</span>
                <b>${driver.hours_today} hrs / 10.0h max</b>
              </div>
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-secondary)">Completed Trips:</span>
                <b>${driver.trips} Hauls</b>
              </div>
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-secondary)">Distance Logged:</span>
                <b>${truck.distance_km || 14.2} km</b>
              </div>
              <div style="display:flex;justify-content:space-between">
                <span style="color:var(--text-secondary)">Driver Skill Rating:</span>
                <b style="color:var(--accent)">${Math.round((driver.skill || 0.85) * 100)}% Proficiency</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Ready Missions Queue Table -->
    <div class="panel-light" style="padding:0;overflow-x:auto">
      <div class="driver-queue-toolbar">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <h3 style="margin:0;font-size:16px"><span>Transfer Manifest Queue</span></h3>
          <span class="subtitle">${eligibleCount} containers ready</span>
          <span class="driver-selected-pill" id="driver-selected-count">${selectedCount} selected</span>
        </div>
        <div class="driver-queue-actions">
          ${selectedCount > 0 ? `
            <button type="button" id="driver-clear-sel-btn" class="btn btn-tertiary sm" data-a="driverClearSelection">Clear Selection</button>
          ` : ''}
          <button type="button" id="driver-select-all-claim-btn" class="btn btn-secondary sm" data-a="driverSelectAllAndClaim" ${eligibleCount === 0 ? 'disabled title="No eligible containers in queue"' : ''}>
            ${iconSvg("checkCircle", 14)} <span>Select All &amp; Claim</span>
          </button>
          <button type="button" id="driver-bulk-claim-btn" class="btn btn-primary sm" data-a="driverBulkClaim" ${selectedCount === 0 ? 'disabled title="Select at least one container"' : ''}>
            ${iconSvg("truck", 14)} <span>Claim &amp; Load Selected (${selectedCount})</span>
          </button>
        </div>
      </div>

      <table class="port-table">
        <thead>
          <tr>
            <th style="width:42px;text-align:center">
              <input type="checkbox" id="driver-select-all" class="driver-queue-chk" data-a="driverToggleAll" aria-label="Select all eligible containers" ${allSelected ? 'checked' : ''} ${eligibleCount === 0 ? 'disabled' : ''} data-indeterminate="${partiallySelected ? '1' : '0'}">
            </th>
            <th>Container ID</th>
            <th>Vessel</th>
            <th>Cargo Type</th>
            <th>Priority</th>
            <th>Current Location</th>
            <th>Destination</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${readyMissions.length ? readyMissions.slice(0, 10).map(renderQueueRow).join("") : `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:20px">No pending manifest containers waiting.</td></tr>`}
        </tbody>
      </table>
      ${readyMissions.length > 10 ? `
        <details style="padding:10px 16px;border-top:1px solid var(--border-subtle)">
          <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--accent)">Show all (${readyMissions.length - 10} more)</summary>
          <table class="port-table" style="margin-top:8px">
            <tbody>
              ${readyMissions.slice(10).map(renderQueueRow).join("")}
            </tbody>
          </table>
        </details>
      ` : ''}
    </div>
  </div>`;
};

// Login & RBAC Access Denied Views
V.login = function() {
  var redirectTarget = window.POST_LOGIN_REDIRECT || "#admin";
  return `<div class="landing-page-wrap" style="min-height:calc(100vh - var(--total-nav-h, 100px));display:flex;align-items:center;justify-content:center;padding:32px 16px;background:var(--dm-paper)">
    <div style="width:min(440px,100%);background:#FFFFFF;border:1px solid #DCE1E6;border-radius:8px;padding:28px;box-shadow:0 8px 24px rgba(24,59,80,0.08)">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px">
        <span style="width:42px;height:42px;border-radius:6px;background:rgba(40,122,131,0.1);border:1px solid rgba(40,122,131,0.28);color:#287A83;display:inline-flex;align-items:center;justify-content:center">
          ${iconSvg("lock", 20)}
        </span>
        <div>
          <h2 style="margin:0;font-size:20px;color:#263238;font-weight:600">Operations Center Sign In</h2>
          <p style="margin:2px 0 0;font-size:12.5px;color:#667085">Authenticate to access ${redirectTarget === '#admin' ? 'Administrator Dashboard' : 'your workspace'}</p>
        </div>
      </div>

      ${window.LOGIN_ERROR ? `<div role="alert" style="margin-bottom:14px;padding:10px 12px;border-radius:6px;background:rgba(214,155,66,0.12);border:1px solid rgba(214,155,66,0.45);color:#8A5A10;font-size:12.5px">${esc(window.LOGIN_ERROR)}</div>` : ''}

      <div style="display:flex;flex-direction:column;gap:12px">
        <label style="font-size:12px;color:#667085;display:flex;flex-direction:column;gap:5px">
          <span>Username or Email</span>
          <input type="text" id="login-user" autocomplete="username" placeholder="Enter username or email" style="width:100%;background:#FFFFFF;border:1px solid #CBD2D9;color:#263238;padding:10px 12px;border-radius:6px;font-size:13.5px">
        </label>
        <label style="font-size:12px;color:#667085;display:flex;flex-direction:column;gap:5px">
          <span>Password</span>
          <input type="password" id="login-pass" autocomplete="current-password" placeholder="Enter password" style="width:100%;background:#FFFFFF;border:1px solid #CBD2D9;color:#263238;padding:10px 12px;border-radius:6px;font-size:13.5px">
        </label>
        <button type="button" class="btn lg landing-cta-teal" style="width:100%;margin-top:4px;justify-content:center" data-a="loginSubmit">
          ${iconSvg("shield", 16)} <span>Sign In</span>
        </button>
      </div>

      <div style="margin-top:16px;padding-top:14px;border-top:1px solid #E1E4E8;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#667085">
        <span>Nhava Sheva Terminal · RBAC Protected</span>
        <a href="#home" style="color:#287A83;text-decoration:none;font-weight:500">Back to Overview</a>
      </div>
    </div>
  </div>`;
};

V.accessDenied = function() {
  var user = window.AUTH_USER;
  var roleMap = {
    port_manager: { route: "#port-manager", label: "Port Manager Console" },
    ship_ops: { route: "#ship-ops", label: "Ship Operations Dashboard" },
    berth_manager: { route: "#berth-manager", label: "Berth Management Desk" },
    crane_operator: { route: "#crane-operator", label: "Crane Operator Console" },
    truck_driver: { route: "#truck-driver", label: "Driver Console" },
    fleet_manager: { route: "#fleet-manager", label: "Fleet Logistics Dashboard" },
    warehouse_manager: { route: "#warehouse-manager", label: "Warehouse & Yard Dashboard" },
    dispatch_manager: { route: "#dispatch-manager", label: "Intermodal Dispatch Hub" },
    maintenance_engineer: { route: "#maintenance", label: "Maintenance Engineering" },
    ai_analyst: { route: "#ai-analyst", label: "AI Operations Analyst" }
  };
  var target = (user && roleMap[user.role]) ? roleMap[user.role] : { route: "#pulse", label: "Operations Pulse" };

  return `<div class="landing-page-wrap" style="min-height:calc(100vh - var(--total-nav-h, 100px));display:flex;align-items:center;justify-content:center;padding:32px 16px;background:var(--dm-paper)">
    <div style="width:min(480px,100%);background:#FFFFFF;border:1px solid rgba(214,155,66,0.55);border-radius:8px;padding:28px;text-align:center;box-shadow:0 8px 24px rgba(24,59,80,0.08)">
      <div style="width:48px;height:48px;border-radius:6px;background:rgba(214,155,66,0.14);border:1px solid rgba(214,155,66,0.4);color:#D69B42;display:inline-flex;align-items:center;justify-content:center;margin-bottom:14px">
        ${iconSvg("alertTriangle", 22)}
      </div>
      <h2 style="margin:0 0 8px 0;font-size:22px;color:#263238;font-weight:600">Access Denied (403)</h2>
      <p style="font-size:13.5px;color:#667085;line-height:1.55;margin:0 0 20px 0">
        Administrator privileges are required to open the Admin Control Center.
        ${user ? `Your account (<b>${esc(user.username)}</b> · <code>${esc(user.role)}</code>) does not hold administrator authorization.` : ''}
      </p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <a href="${esc(target.route)}" class="btn lg landing-cta-teal">${iconSvg("layoutDashboard", 16)} <span>Open ${esc(target.label)}</span></a>
        <button type="button" class="btn lg landing-outline-btn" data-a="logout">${iconSvg("logOut", 16)} <span>Sign Out</span></button>
      </div>
    </div>
  </div>`;
};

// Aliases for backwards compatibility
V.dashboard = V.pulse;
V.ships = V.arrivals;
V.fleet = V.equipment;
V.containers = V.yard;
V.warehouse = V.dispatch;
V.analytics = V.insights;
