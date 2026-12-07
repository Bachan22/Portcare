import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const tempDbPath = path.resolve(__dirname, '../data/smoke-temp.db');

// Use temporary database copy BEFORE importing database/server modules
process.env.DB_PATH = tempDbPath;

const { getDatabase, closeDatabase } = await import('../src/db/database.js');
const { seed } = await import('../src/db/seed.js');
const { runChecks } = await import('../src/db/check.js');
const { createApp } = await import('../src/server.js');

if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);

const db = getDatabase(tempDbPath);
seed(db);

const app = createApp();
const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function api(method, urlPath, body) {
  const opts = {
    method,
    headers: { 'Accept': 'application/json' }
  };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function assertInvariants(stepName) {
  const results = runChecks(db);
  for (const r of results) {
    assert.ok(r.ok, `[${stepName}] Invariant failed: ${r.name} (${r.detail})`);
  }
  console.log(`  PASS invariants after: ${stepName}`);
}

try {
  console.log('Running PortSync Smoke Tests against temporary DB...');
  assertInvariants('initial seed');

  // 1. Register ship
  let r = await api('POST', '/api/ships', { name: 'MV SmokeOne', priority: 'High', cargo_type: 'General', container_count: 6, eta_min: 10 });
  assert.equal(r.status, 201);
  assertInvariants('1. register ship');

  // 2. Mark arrived
  r = await api('POST', '/api/ships/MV%20SmokeOne/arrive');
  assert.equal(r.status, 200);
  assert.equal(r.data.ship.status, 'Waiting approval');
  assertInvariants('2. mark arrived');

  // 3. Quick allocate
  r = await api('POST', '/api/allocation/quick', { shipId: 'MV SmokeOne' });
  assert.equal(r.status, 200);
  assert.equal(r.data.allocation.berth, 'B4');
  assertInvariants('3. quick allocate');

  // 4. Register second ship + Approve allocation with overrides (after reopening B3)
  await api('PATCH', '/api/berths/B3/toggle'); // Maintenance -> Vacant
  await api('POST', '/api/ships', { name: 'MV SmokeTwo', priority: 'Medium', cargo_type: 'Reefer', container_count: 4, eta_min: 0 });
  r = await api('POST', '/api/allocation/approve', {
    shipId: 'MV SmokeTwo',
    berthId: 'B3',
    craneId: 'QC-05',
    vehicleId: 'TRK-103',
    driverName: 'Sunil Yadav',
    warehouseName: 'Cold store W3',
    dispatchRoute: 'Road to Pune'
  });
  assert.equal(r.status, 200);
  assertInvariants('4. approve allocation with overrides');

  // 5. Double booking (second call returns 409)
  await api('POST', '/api/ships', { name: 'MV SmokeThree', priority: 'Low', cargo_type: 'General', container_count: 3, eta_min: 5 });
  r = await api('POST', '/api/allocation/approve', {
    shipId: 'MV SmokeThree',
    berthId: 'B3', // already occupied
    craneId: 'QC-03',
    vehicleId: 'TRK-104',
    driverName: 'Meera Nair',
    warehouseName: 'Warehouse W1',
    dispatchRoute: 'Road to Nashik'
  });
  assert.equal(r.status, 409);
  assertInvariants('5. double booking rejected (409)');

  // 6. Depart MV SmokeOne
  r = await api('POST', '/api/ships/MV%20SmokeOne/depart');
  assert.equal(r.status, 200);
  assertInvariants('6. depart');

  // 7. Bulk container move (MV SmokeOne containers are at stage 1 -> move to stage 2)
  let state = (await api('GET', '/api/state')).data;
  const smokeOneIds = state.conts.filter(c => c.ship === 'MV SmokeOne').map(c => c.id);
  r = await api('POST', '/api/containers/move', { ids: smokeOneIds, toStage: 2 });
  assert.equal(r.status, 200);
  assertInvariants('7. bulk container move (1 -> 2)');

  // 8. Invalid moves (skipping stage 2 -> 4, backward 2 -> 1, and unallocated ship 0 -> 1)
  r = await api('POST', '/api/containers/move', { ids: smokeOneIds, toStage: 4 });
  assert.equal(r.status, 400);
  r = await api('POST', '/api/containers/move', { ids: smokeOneIds, toStage: 1 });
  assert.equal(r.status, 400);
  const smokeThreeIds = state.conts.filter(c => c.ship === 'MV SmokeThree').map(c => c.id);
  r = await api('POST', '/api/containers/move', { ids: smokeThreeIds, toStage: 1 });
  assert.equal(r.status, 409);
  assert.equal(r.data.needsAllocation, true);
  assertInvariants('8. invalid moves rejected');

  // 9. Crane to maintenance
  r = await api('POST', '/api/cranes/QC-04/toggle-service');
  assert.equal(r.status, 200);
  assert.equal(r.data.crane.status, 'Maintenance');
  assertInvariants('9. crane to maintenance');

  // 10. Driver off duty
  r = await api('POST', '/api/drivers/Ravi%20Patil/toggle-duty');
  assert.equal(r.status, 200);
  assert.equal(r.data.driver.duty, 'Off duty');
  assertInvariants('10. driver off duty');

  // 11. Dispatch departed (containers go In transit, stage 3)
  state = (await api('GET', '/api/state')).data;
  const smokeOneCont = state.conts.find(c => c.ship === 'MV SmokeOne');
  const dispId = smokeOneCont.dispatch_id;
  r = await api('POST', `/api/dispatches/${dispId}/depart`);
  assert.equal(r.status, 200);
  state = (await api('GET', '/api/state')).data;
  const movedConts = state.conts.filter(c => c.dispatch_id === dispId);
  assert.ok(movedConts.every(c => c.stage === 3 && c.location === 'In transit'));
  assertInvariants('11. dispatch departed (containers In transit)');

  // 11b. Breakdown, Delay, Alert Dismiss & Full Depart Flow
  r = await api('POST', '/api/cranes/QC-03/breakdown', { reason: 'Smoke test hoist fault' });
  assert.equal(r.status, 201);
  assert.equal(r.data.crane.status, 'Maintenance');
  assertInvariants('11b. crane breakdown');

  r = await api('POST', '/api/vehicles/TRK-104/breakdown', { reason: 'Smoke test tire fault' });
  assert.equal(r.status, 201);
  assert.equal(r.data.vehicle.status, 'Maintenance');
  assertInvariants('11c. vehicle breakdown');

  const tripsRes = await api('GET', '/api/driver-trips');
  if (tripsRes.status === 200 && Array.isArray(tripsRes.data) && tripsRes.data.length > 0) {
    const tripId = tripsRes.data[0].id;
    r = await api('POST', `/api/driver-trips/${tripId}/delay`, { reason: 'Gate traffic', delayMinutes: 10 });
    assert.equal(r.status, 201);
  }

  // Depart Flow: allocate a ship, verify alert + berth + crane/truck release + audit log
  r = await api('POST', '/api/ships', { name: 'MV DepartSmoke', priority: 'High', cargo_type: 'General', container_count: 4, eta_min: 0 });
  assert.equal(r.status, 201);
  r = await api('POST', '/api/ships/arrive', { name: 'MV DepartSmoke' });
  assert.equal(r.status, 200);
  r = await api('POST', '/api/allocation/quick', { shipId: 'MV DepartSmoke' });
  assert.equal(r.status, 200);
  const preDepState = (await api('GET', '/api/state')).data;
  const depShipPre = preDepState.ships.find(s => s.name === 'MV DepartSmoke');
  const depBerthId = depShipPre.berth_id;
  assert.ok(depBerthId, 'MV DepartSmoke should have a berth before depart');

  r = await api('POST', '/api/ships/depart', { name: 'MV DepartSmoke', confirm: true });
  assert.equal(r.status, 200);
  const postDepState = (await api('GET', '/api/state')).data;
  const depShipPost = postDepState.ships.find(s => s.name === 'MV DepartSmoke');
  const freedBerth = postDepState.berths.find(b => b.id === depBerthId);
  assert.equal(depShipPost.status, 'Departed');
  assert.equal(depShipPost.berth_id, null);
  assert.equal(freedBerth.status, 'Vacant');
  assert.equal(freedBerth.ship_id, null);
  assert.ok(!postDepState.alerts.some(a => (a.message || '').includes('MV DepartSmoke')), 'Departed ship alert should be dismissed');

  const auditRes = await api('GET', '/api/auth/audit-logs');
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.data.some(l => l.action === 'SHIP_DEPART' && l.resource === 'MV DepartSmoke'), 'SHIP_DEPART audit log must exist');
  assertInvariants('11d. full depart flow');

  // Alert dismiss
  if (postDepState.alerts.length > 0) {
    const aid = postDepState.alerts[0].id;
    r = await api('DELETE', `/api/alerts/${aid}`);
    assert.equal(r.status, 200);
  }

  // Static audit: every data-a in frontend HTML/views has a handler in actions.js
  const feRoot = path.resolve(process.cwd(), '../frontend');
  const actionsJs = fs.readFileSync(path.join(feRoot, 'js/actions.js'), 'utf8');
  const exportJs = fs.readFileSync(path.join(feRoot, 'js/exportView.js'), 'utf8');
  const definedActs = new Set([
    ...[...actionsJs.matchAll(/ACT\.([a-zA-Z0-9_]+)\s*=/g)].map(m => m[1]),
    ...[...exportJs.matchAll(/ACT\.([a-zA-Z0-9_]+)\s*=/g)].map(m => m[1])
  ]);
  const uiFiles = [
    path.join(feRoot, 'index.html'),
    path.join(feRoot, 'js/views.js'),
    path.join(feRoot, 'js/exportView.js'),
    path.join(feRoot, 'js/roleViews.js')
  ];
  for (const uf of uiFiles) {
    const content = fs.readFileSync(uf, 'utf8');
    for (const m of content.matchAll(/data-a=["']([a-zA-Z0-9_]+)["']/g)) {
      assert.ok(definedActs.has(m[1]), `Missing ACT handler for data-a="${m[1]}" in ${path.basename(uf)}`);
    }
  }
  console.log('  PASS frontend data-a handler coverage audit');

  // 11e. Lifecycle Tests: Warehouse dispatch, Dispatch advance, Maintenance sync, Ship recycling, and Selectors
  // (a) Maintenance sync: toggle QC-05 to Maintenance -> ticket created -> resolve returns QC-05 to Idle
  r = await api('POST', '/api/cranes/QC-05/toggle-service');
  assert.equal(r.status, 200);
  assert.equal(r.data.crane.status, 'Maintenance');
  let maintList = (await api('GET', '/api/maintenance')).data;
  const qc05Ticket = maintList.find(m => m.asset_id === 'QC-05' && !m.done);
  assert.ok(qc05Ticket, 'QC-05 must have an open maintenance ticket');
  const maintState = (await api('GET', '/api/state')).data;
  const maintAssetsCount = maintState.cranes.filter(c => c.status === 'Maintenance').length
                         + maintState.vehicles.filter(v => v.status === 'Maintenance').length;
  assert.equal(maintState.maintenance.length, maintAssetsCount, 'Open maintenance tickets must equal assets in Maintenance');

  r = await api('POST', `/api/maintenance/${qc05Ticket.id}/resolve`);
  assert.equal(r.status, 200);
  const afterResolveState = (await api('GET', '/api/state')).data;
  assert.equal(afterResolveState.cranes.find(c => c.id === 'QC-05').status, 'Idle', 'Resolving ticket must return QC-05 to Idle');

  // (b) Warehouse dispatch lowers units & % consistently + Dispatch lifecycle Planned -> Loading -> En Route -> Delivered
  const whBefore = (await api('GET', '/api/warehouses/1')).data;
  const dispWhRes = await api('POST', '/api/warehouses/1/dispatch', { dispatchAll: true, mode: 'Rail', destination: 'Delhi ICD' });
  assert.equal(dispWhRes.status, 201);
  const whAfter = dispWhRes.data.warehouse;
  assert.ok(whAfter.used_units < whBefore.used_units || whAfter.used_units === 0, 'Warehouse used_units must drop after dispatch');
  assert.equal(whAfter.utilization_pct, Math.min(100, Math.round((whAfter.used_units / whAfter.capacity_units) * 100)), 'Warehouse % must match used/capacity');

  const createdDispId = dispWhRes.data.dispatch.id;
  assert.equal(dispWhRes.data.dispatch.status, 'Planned');
  r = await api('POST', `/api/dispatches/${createdDispId}/advance`);
  assert.equal(r.data.dispatch.status, 'Loading');
  r = await api('POST', `/api/dispatches/${createdDispId}/advance`);
  assert.equal(r.data.dispatch.status, 'En Route');
  r = await api('POST', `/api/dispatches/${createdDispId}/advance`);
  assert.equal(r.data.dispatch.status, 'Delivered');

  // (c) Depart all docked ships -> generate arrivals refills queue without restart
  let sState = (await api('GET', '/api/state')).data;
  for (const docked of sState.ships.filter(s => s.status === 'Docked')) {
    r = await api('POST', '/api/ships/depart', { name: docked.name, confirm: true });
    assert.equal(r.status, 200);
  }
  r = await api('POST', '/api/ships/generate', { count: 3 });
  assert.equal(r.status, 201);
  assert.ok(r.data.ships.length >= 3, 'Generate arrivals must refill queue');
  sState = (await api('GET', '/api/state')).data;
  assert.ok(sState.ships.some(s => s.status === 'Approaching'), 'Recycled/generated ships must be Approaching');

  // (d) Selectors consistency check against live state
  const vm = await import('node:vm');
  const selectorsCode = fs.readFileSync(path.join(feRoot, 'js/selectors.js'), 'utf8');
  const sandbox = { globalThis: {} };
  vm.runInNewContext(selectorsCode, sandbox);
  const Sel = sandbox.globalThis.Selectors;
  const bStats = Sel.getBerthStats(sState);
  const cStats = Sel.getCraneStats(sState);
  assert.equal(bStats.total, sState.berths.length);
  assert.equal(bStats.occupied, sState.berths.filter(b => b.status === 'Occupied').length);
  assert.equal(cStats.idle, sState.cranes.filter(c => c.status === 'Idle').length);
  console.log('  PASS lifecycle, warehouse, dispatch, maintenance & selector checks');

  // 11f. Export Loading Flow
  r = await api('POST', '/api/admin/reset');
  assert.equal(r.status, 200);

  // Empty ship confirm test on MV Kaveri (0 export containers)
  r = await api('POST', '/api/ships/depart', { name: 'MV Kaveri' });
  assert.equal(r.status, 200);
  assert.equal(r.data.needsConfirm, true, 'Departing empty ship without confirm must return needsConfirm');
  r = await api('POST', '/api/ships/depart', { name: 'MV Kaveri', confirm: true });
  assert.equal(r.status, 200);
  assert.equal(r.data.ship.status, 'Departed');

  // Arrive MV ExportSmoke with 6 import containers -> allocate -> discharge all
  r = await api('POST', '/api/ships', { name: 'MV ExportSmoke', priority: 'High', cargo_type: 'General', container_count: 6, eta_min: 0 });
  assert.equal(r.status, 201);
  r = await api('POST', '/api/ships/arrive', { name: 'MV ExportSmoke' });
  assert.equal(r.status, 200);
  r = await api('POST', '/api/allocation/quick', { shipId: 'MV ExportSmoke' });
  assert.equal(r.status, 200);

  let expState = (await api('GET', '/api/state')).data;
  const deliveredBefore = expState.kpis.pipelineCounts[4];
  const impConts = expState.conts.filter(c => c.ship === 'MV ExportSmoke' && c.direction !== 'export');
  // Stage 1 -> 2 (discharged to dock/yard)
  r = await api('POST', '/api/containers/move', { ids: impConts.map(c => c.id), toStage: 2 });
  assert.equal(r.status, 200);

  // Create 4 export containers in Cold store W3 (plenty of room)
  const w3List = (await api('GET', '/api/warehouses')).data;
  const w3Block = w3List.find(w => w.name === 'Cold store W3') || w3List[0];
  const w3Before = (await api('GET', `/api/warehouses/${w3Block.id}`)).data;
  r = await api('POST', '/api/export/containers', { count: 4, cargo_type: 'Machinery', destination_port: 'Rotterdam', block_id: w3Block.id });
  assert.equal(r.status, 201);
  const createdExpIds = r.data.containers.map(c => c.id);
  const w3AfterCreate = (await api('GET', `/api/warehouses/${w3Block.id}`)).data;
  assert.equal(w3AfterCreate.used_units, w3Before.used_units + 4, 'Block used_units must increase by 4');

  // Book 4 onto MV ExportSmoke
  r = await api('POST', '/api/export/book', { vessel_id: 'MV ExportSmoke', container_ids: createdExpIds });
  assert.equal(r.status, 200);
  assert.equal(r.data.booked.length, 4);

  // Capacity limit enforcement (ship capacity_teu = 24; creating 21 more exceeds 24)
  r = await api('POST', '/api/export/containers', { count: 21, cargo_type: 'General', destination_port: 'Singapore', block_id: w3Block.id });
  if (r.status === 201) {
    const tooManyIds = r.data.containers.map(c => c.id);
    const capRes = await api('POST', '/api/export/book', { vessel_id: 'MV ExportSmoke', container_ids: tooManyIds });
    assert.equal(capRes.status, 409, 'Booking past ship capacity must fail with 409');
  }

  // Crane unavailable check: put assigned crane in Maintenance -> step fails cleanly without changing state
  const ov1 = (await api('GET', '/api/export/overview')).data;
  const expVessel = ov1.vessels.find(v => v.name === 'MV ExportSmoke');
  assert.ok(expVessel && expVessel.crane_id, 'MV ExportSmoke must have an assigned crane');
  await api('POST', `/api/cranes/${expVessel.crane_id}/toggle-service`);
  const failStep = await api('POST', '/api/export/load/step', { vessel_id: 'MV ExportSmoke' });
  assert.equal(failStep.status, 409, 'Loading without available crane must fail cleanly');
  await api('POST', `/api/cranes/${expVessel.crane_id}/toggle-service`);

  // Start loading & load all 4 containers
  r = await api('POST', '/api/export/load/start', { vessel_id: 'MV ExportSmoke' });
  assert.equal(r.status, 200);
  for (let i = 0; i < 4; i++) {
    r = await api('POST', '/api/export/load/step', { vessel_id: 'MV ExportSmoke' });
    assert.equal(r.status, 200);
  }

  const ovLoaded = (await api('GET', '/api/export/overview')).data;
  const expLoadedVessel = ovLoaded.vessels.find(v => v.name === 'MV ExportSmoke');
  assert.equal(expLoadedVessel.onboard_count, 4, 'Onboard count must be 4 before departure');
  assert.equal(expLoadedVessel.export_phase, 'ready_to_depart');
  const w3AfterLoad = (await api('GET', `/api/warehouses/${w3Block.id}`)).data;
  assert.equal(w3AfterLoad.used_units, w3AfterCreate.used_units - 4, 'Block used_units must decrease by 4 after loading');

  // Depart with 4 export containers onboard (no confirm needed)
  r = await api('POST', '/api/ships/depart', { name: 'MV ExportSmoke' });
  assert.equal(r.status, 200);
  assert.equal(r.data.ship.status, 'Departed');

  const postExpState = (await api('GET', '/api/state')).data;
  assert.equal(postExpState.kpis.exportedContainers, 4, 'Exported KPI must equal 4');
  assert.equal(postExpState.kpis.pipelineCounts[4], deliveredBefore, 'Import Delivered count must be unchanged');
  const exportedRows = postExpState.conts.filter(c => createdExpIds.includes(c.id));
  assert.ok(exportedRows.every(c => c.export_stage === 'exported'), 'All 4 export containers must be marked exported');

  const expAudits = (await api('GET', '/api/auth/audit-logs')).data;
  assert.ok(expAudits.some(l => l.action === 'EXPORT_BOOKED' && l.resource === 'MV ExportSmoke'));
  assert.ok(expAudits.some(l => l.action === 'EXPORT_CONTAINER_LOADED'));
  assertInvariants('11f. full export flow');

  // 11g. Real Frontend Export Handler & MV Godavari End-to-End Check (using index.html script order)
  await api('POST', '/api/admin/reset');
  // Put MV Godavari on B1 and discharge its import cargo so export_phase = 'discharged'
  await api('POST', '/api/ships/depart', { name: 'MV Kaveri', confirm: true });
  await api('POST', '/api/ships', { name: 'MV Godavari', priority: 'High', cargo_type: 'General', container_count: 4, eta_min: 0 });
  await api('POST', '/api/ships/arrive', { name: 'MV Godavari' });
  await api('POST', '/api/allocation/quick', { shipId: 'MV Godavari' });
  const godavariInitState = (await api('GET', '/api/state')).data;
  const godavariImp = godavariInitState.conts.filter(c => c.ship === 'MV Godavari' && c.direction !== 'export');
  await api('POST', '/api/containers/move', { ids: godavariImp.map(c => c.id), toStage: 2 });
  const statePreExport = (await api('GET', '/api/state')).data;
  const importCountsBefore = [...statePreExport.kpis.pipelineCounts];

  const indexHtml = fs.readFileSync(path.join(feRoot, 'index.html'), 'utf8');
  const scriptSrcs = [...indexHtml.matchAll(/<script\s+src=["'](js\/[^"']+)["']><\/script>/g)]
    .map(m => m[1])
    .filter(s => s !== 'js/main.js');

  const toasts = [];
  const createdElements = [];
  const elementsById = new Map();
  let lastExportHtml = '';
  let checkedExpIds = [];

  function makeMockEl(tag, id) {
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: id || '',
      value: '',
      innerHTML: '',
      textContent: '',
      checked: false,
      disabled: false,
      className: '',
      style: {},
      dataset: {},
      classList: { add() {}, remove() {}, contains() { return false; } },
      setAttribute() {},
      removeAttribute() {},
      appendChild(child) { createdElements.push(child); return child; },
      remove() { if (el.id) elementsById.delete(el.id); }
    };
    if (el.id) elementsById.set(el.id, el);
    return el;
  }

  const toastEl = makeMockEl('DIV', 'toast');
  let _toastText = '';
  Object.defineProperty(toastEl, 'textContent', {
    get() { return _toastText; },
    set(v) { _toastText = String(v); toasts.push(_toastText); }
  });

  const feSandbox = {
    console,
    FormData,
    setTimeout,
    clearTimeout,
    fetch: (url, opts = {}) => fetch(`${baseUrl}${url}`, {
      ...opts,
      headers: opts.headers || {}
    }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { hash: '#export', search: '' },
    confirm: () => true,
    alert: () => {},
    toast: (msg) => { toasts.push(String(msg)); },
    esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    safeRender: () => { lastExportHtml = feSandbox.V.export(); },
    render: () => { lastExportHtml = feSandbox.V.export(); },
    refresh: async () => {
      const rState = await api('GET', '/api/state');
      feSandbox.D.ships = rState.data.ships;
      feSandbox.D.berths = rState.data.berths;
      feSandbox.D.cranes = rState.data.cranes;
      feSandbox.D.vehicles = rState.data.vehicles;
      feSandbox.D.conts = rState.data.conts;
      feSandbox.D.wh = rState.data.wh;
      feSandbox.D.kpis = rState.data.kpis;
    },
    broadcastLocalSync: () => {},
    document: {
      body: makeMockEl('BODY'),
      createElement: (tag) => makeMockEl(tag),
      getElementById: (id) => {
        if (elementsById.has(id)) return elementsById.get(id);
        if (id === 'exm-count' || id === 'exm-cargo' || id === 'exm-port' || id === 'exm-block' || id === 'exm-submit' || id === 'exm-close' || id === 'exm-cancel') {
          const m = makeMockEl('INPUT', id);
          elementsById.set(id, m);
          return m;
        }
        return null;
      },
      querySelector: (sel) => (sel === '#toast' || sel === '#toast-text' ? toastEl : null),
      querySelectorAll: (sel) => {
        if (sel.includes('.exp-chk:checked')) {
          return checkedExpIds.map(id => ({ value: id, checked: true, disabled: false }));
        }
        if (sel.includes('.exp-chk:not(:disabled)')) {
          return (feSandbox.D.conts || [])
            .filter(c => c.direction === 'export' && c.export_stage === 'export_in_yard' && !c.booked_vessel_id)
            .map(c => ({ value: c.id, checked: false, disabled: false }));
        }
        return [];
      },
      addEventListener: () => {}
    }
  };
  feSandbox.window = feSandbox;
  feSandbox.globalThis = feSandbox;

  for (const src of scriptSrcs) {
    const code = fs.readFileSync(path.join(feRoot, src), 'utf8');
    vm.runInNewContext(code, feSandbox, { filename: src });
  }

  await feSandbox.refresh();
  lastExportHtml = feSandbox.V.export();

  // Verify every data-a rendered on #export has a live function on ACT
  for (const m of lastExportHtml.matchAll(/data-a=["']([a-zA-Z0-9_]+)["']/g)) {
    assert.equal(typeof feSandbox.ACT[m[1]], 'function', `#export data-a="${m[1]}" must have a registered ACT handler`);
  }

  // Step 1: Select MV Godavari
  feSandbox.ACT.exportSelectVessel('MV Godavari');
  assert.equal(feSandbox.window.EXPORT_SELECTED_VESSEL, 'MV Godavari');

  // Step 2: Generate sample (4) via real handler
  const sampleBtn = makeMockEl('BUTTON');
  await feSandbox.ACT.exportSampleCargo(4, sampleBtn);
  assert.ok(toasts.some(t => t.includes('Generated 4 sample export container')), 'Sample cargo toast expected, got: ' + JSON.stringify(toasts));
  const sample4Ids = feSandbox.D.conts.filter(c => c.direction === 'export' && c.export_stage === 'export_in_yard').map(c => c.id);
  assert.equal(sample4Ids.length, 4, '4 export containers should appear in yard');
  for (const id of sample4Ids) {
    assert.ok(lastExportHtml.includes(id), `Rendered #export table must show ${id}`);
  }

  // Step 3: Add export container modal validation + creation via real handler
  feSandbox.ACT.exportOpenAddModal();
  const modalSubmit = elementsById.get('exm-submit');
  assert.ok(modalSubmit && typeof modalSubmit.onclick === 'function', 'Add export modal submit handler must be attached');
  feSandbox.document.getElementById('exm-count').value = '0';
  feSandbox.document.getElementById('exm-cargo').value = 'General';
  feSandbox.document.getElementById('exm-port').value = 'Rotterdam';
  feSandbox.document.getElementById('exm-block').value = String(feSandbox.Selectors.getWarehouseStats().list[0].id);
  await modalSubmit.onclick.call(modalSubmit);
  assert.ok(toasts.some(t => t.includes('between 1 and 20')), 'Invalid modal count must show validation toast');

  // Step 4: Tick all 4 and Book on MV Godavari
  checkedExpIds = [...sample4Ids];
  const bookBtn = makeMockEl('BUTTON');
  await feSandbox.ACT.exportBookSelected('MV Godavari', bookBtn);
  assert.ok(toasts.some(t => t.includes('Booked 4 export container')), 'Book toast expected');
  assert.ok(lastExportHtml.includes('data-a="exportStartLoad" data-i="MV Godavari" >Start loading') || !/data-a="exportStartLoad"[^>]*disabled/.test(lastExportHtml), 'Start loading must be enabled after booking');
  assert.ok(/data-a="exportStepLoad"[^>]*disabled/.test(lastExportHtml), 'Load next must remain disabled before Start loading');

  // Step 5: Start loading
  await feSandbox.ACT.exportStartLoad('MV Godavari', makeMockEl('BUTTON'));
  assert.ok(!/data-a="exportStepLoad"[^>]*disabled/.test(lastExportHtml), 'Load next must be enabled in loading phase');
  assert.ok(!/data-a="exportAutoLoad"[^>]*disabled/.test(lastExportHtml), 'Load all (auto) must be enabled in loading phase');
  assert.ok(!/data-a="exportCancelLoad"[^>]*disabled/.test(lastExportHtml), 'Cancel must be enabled in loading phase');

  // Step 6: Load next (1)
  await feSandbox.ACT.exportStepLoad('MV Godavari', makeMockEl('BUTTON'));
  assert.ok(feSandbox.window.EXPORT_STEP_TEXT.includes('MV Godavari'), 'Step text must show transfer details');
  assert.ok(lastExportHtml.includes('1/4 loaded'), 'Loading queue must show 1/4 loaded');
  assert.equal(feSandbox.window.EXPORT_SELECTED_VESSEL, 'MV Godavari', 'Selected vessel must persist across re-render');

  // Step 7: Cancel remaining 3, then re-book & Load all (auto)
  await feSandbox.ACT.exportCancelLoad('MV Godavari', makeMockEl('BUTTON'));
  assert.ok(toasts.some(t => t.includes('cancelled')), 'Cancel toast expected');
  const remaining3 = feSandbox.D.conts.filter(c => c.direction === 'export' && c.export_stage === 'export_in_yard').map(c => c.id);
  assert.equal(remaining3.length, 3);
  checkedExpIds = [...remaining3];
  await feSandbox.ACT.exportBookSelected('MV Godavari', makeMockEl('BUTTON'));
  await feSandbox.ACT.exportStartLoad('MV Godavari', makeMockEl('BUTTON'));
  await feSandbox.ACT.exportAutoLoad('MV Godavari', makeMockEl('BUTTON'));
  for (let w = 0; w < 25; w++) {
    await new Promise(res => setTimeout(res, 350));
    await feSandbox.refresh();
    const gShip = feSandbox.D.ships.find(s => s.name === 'MV Godavari');
    if (gShip && gShip.export_phase === 'ready_to_depart') break;
  }
  lastExportHtml = feSandbox.V.export();
  assert.ok(lastExportHtml.includes('4 / 24'), 'MV Godavari must show Onboard 4 / 24');
  assert.ok(lastExportHtml.includes('4/4 loaded'), 'Loading queue must show 4/4 loaded');

  // Step 8: Depart MV Godavari with 4 containers -> KPI exportedContainers = 4, import counts unchanged
  await feSandbox.ACT.dep('MV Godavari', makeMockEl('BUTTON'));
  assert.equal(feSandbox.D.kpis.exportedContainers, 4, 'Exported containers KPI must show 4');
  assert.deepEqual(feSandbox.D.kpis.pipelineCounts, importCountsBefore, 'Import pipeline counts must remain unchanged');
  console.log('  PASS 11g. frontend Export handlers & MV Godavari E2E check');

  // 11h. Twin ViewModel, Loading Badge, Live Sync & Reconciliation checks
  const vmEmptySnap = {
    ships: [
      { id: 'S1', name: 'MV A', status: 'Approaching' },
      { id: 'S2', name: 'MV B', status: 'Waiting approval' }
    ],
    berths: [{ id: 'B1', status: 'Vacant' }, { id: 'B2', status: 'Vacant' }],
    cranes: [{ id: 'QC-01', status: 'Idle' }],
    vehicles: [{ id: 'TRK-101', status: 'Idle' }],
    trackedContainers: []
  };
  const vm0 = feSandbox.getTwinViewModel(vmEmptySnap);
  assert.equal(vm0.docked, 0);
  assert.equal(vm0.waiting, 2);
  assert.equal(vm0.berthsUsed, 0);
  assert.equal(vm0.loadingVessels.length, 0, 'No loading badge when 0 docked / nothing loading');

  for (let loaded = 0; loaded <= 4; loaded++) {
    const conts = [1, 2, 3, 4].map(idx => ({
      id: `EXP-VM-${idx}`,
      direction: 'export',
      booked_vessel_id: 'MV Godavari',
      export_stage: idx <= loaded ? 'export_on_vessel' : 'export_in_yard',
      stage: idx <= loaded ? 0 : 1
    }));
    const snapLoading = {
      ships: [{ id: 'MV Godavari', name: 'MV Godavari', status: 'Docked', berth_id: 'B1', export_phase: 'loading', capacity_teu: 24 }],
      berths: [{ id: 'B1', status: 'Occupied', ship: 'MV Godavari' }],
      cranes: [{ id: 'QC-01', status: 'Active' }],
      vehicles: [{ id: 'TRK-101', status: 'Idle' }],
      trackedContainers: conts
    };
    const vmL = feSandbox.getTwinViewModel(snapLoading);
    assert.equal(vmL.docked, 1);
    assert.equal(vmL.berthsUsed, 1);
    assert.equal(vmL.loadingVessels.length, 1);
    assert.equal(vmL.loadingVessels[0].text, `MV Godavari: loading ${loaded} of 4`);
  }

  const vmDone = feSandbox.getTwinViewModel({
    ships: [{ id: 'MV Godavari', name: 'MV Godavari', status: 'Docked', berth_id: 'B1', export_phase: 'ready_to_depart', capacity_teu: 24 }],
    berths: [{ id: 'B1', status: 'Occupied', ship: 'MV Godavari' }],
    cranes: [{ id: 'QC-01', status: 'Idle' }],
    vehicles: [{ id: 'TRK-101', status: 'Idle' }],
    trackedContainers: [1, 2, 3, 4].map(idx => ({ id: `EXP-VM-${idx}`, direction: 'export', booked_vessel_id: 'MV Godavari', export_stage: 'export_on_vessel', stage: 0 }))
  });
  assert.equal(vmDone.loadingVessels.length, 0, 'Loading badge must disappear when export_phase is ready_to_depart');
  assert.equal(vmDone.perShip['MV Godavari'].total_onboard, 4);

  assert.equal(feSandbox.getLiveSyncStatus(100000, 102000).state, 'live');
  assert.equal(feSandbox.getLiveSyncStatus(100000, 102000).label, 'Live Sync');
  assert.equal(feSandbox.getLiveSyncStatus(100000, 115000).state, 'reconnecting');
  assert.equal(feSandbox.getLiveSyncStatus(100000, 115000).label, 'Reconnecting');
  assert.equal(feSandbox.getLiveSyncStatus(100000, 135000).state, 'offline');
  assert.equal(feSandbox.getLiveSyncStatus(100000, 135000).label, 'Offline');
  console.log('  PASS 11h. Twin ViewModel, Loading Badge & Live Sync checks');

  // 11i. Already-claimed container returns HTTP 200 ok:false (no 409) & 3x empty ship depart & 4 berths
  await api('POST', '/api/admin/reset');
  const s11i = (await api('GET', '/api/state')).data;
  assert.equal(s11i.berths.length, 4, 'Berth count must be exactly 4');
  const stage1Cont = s11i.conts.find(c => c.direction !== 'export' && c.stage === 1 && !c.assigned_driver_name);
  if (stage1Cont) {
    const loginRes = await api('POST', '/api/auth/login', { username: 'admin', password: 'password123' });
    const token = loginRes.data.token;
    const claimHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const claim1 = await fetch(`${baseUrl}/api/containers/claim`, {
      method: 'POST', headers: claimHeaders, body: JSON.stringify({ containerIds: [stage1Cont.id], driverName: 'Ravi Patil' })
    });
    assert.equal(claim1.status, 200);
    const claim2 = await fetch(`${baseUrl}/api/containers/claim`, {
      method: 'POST', headers: claimHeaders, body: JSON.stringify({ containerIds: [stage1Cont.id], driverName: 'Sunil Yadav' })
    });
    assert.equal(claim2.status, 200, 'Already-claimed container must return HTTP 200 (no 409 console error)');
    const claim2Body = await claim2.json();
    assert.equal(claim2Body.ok, false);
    assert.equal(claim2Body.code, 'ALREADY_CLAIMED');
  }
  for (let dTry = 1; dTry <= 3; dTry++) {
    const shName = `MV EmptyRepeat${dTry}`;
    await api('POST', '/api/ships', { name: shName, priority: 'Medium', cargo_type: 'General', container_count: 2, eta_min: 0 });
    await api('POST', '/api/ships/arrive', { name: shName });
    await api('POST', '/api/allocation/quick', { shipId: shName });
    const depWarn = await api('POST', '/api/ships/depart', { name: shName });
    assert.equal(depWarn.status, 200);
    assert.equal(depWarn.data.needsConfirm, true);
    const depConfirm = await api('POST', '/api/ships/depart', { name: shName, confirm: true });
    assert.equal(depConfirm.status, 200);
    assert.equal(depConfirm.data.ship.status, 'Departed');
  }
  console.log('  PASS 11i. Already-claimed 200 ok:false, 3x empty depart, 4 berths');

  // 11j. Driver Console Atomic Batch Claim & Confirm
  await api('POST', '/api/admin/reset');
  await feSandbox.refresh();
  feSandbox.window.ACTIVE_DRIVER_NAME = 'Ravi Patil';
  feSandbox.window.DRIVER_BATCH_TOTAL = 0;
  feSandbox.window.DRIVER_MISSION_SELECTED_IDS = [];
  const driverHtmlEmpty = feSandbox.V.driver();
  assert.ok(driverHtmlEmpty.includes('No active haul'), 'Empty driver mission card must show No active haul even with seeded stage 3 containers');
  assert.ok(!driverHtmlEmpty.includes('driverConfirmAll'), 'Empty driver mission card must have no Confirm buttons');

  const dLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'password123' });
  const dHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${dLogin.data.token}` };
  const readyQueue = feSandbox.D.conts.filter(c => c.direction !== 'export' && c.stage === 1 && !c.assigned_driver_name);
  assert.ok(readyQueue.length >= 4, 'Need at least 4 unclaimed stage 1 containers for driver batch test');
  const batch3 = readyQueue.slice(0, 3).map(c => c.id);

  // Atomicity: 2 valid + 1 invalid -> nothing changes
  const badBatchRes = await fetch(`${baseUrl}/api/driver/claim-batch`, {
    method: 'POST', headers: dHeaders, body: JSON.stringify({ driverName: 'Ravi Patil', container_ids: [batch3[0], 'INVALID-ID-999', batch3[1]] })
  });
  const badBatchBody = await badBatchRes.json();
  assert.equal(badBatchBody.ok, false, 'Atomic batch with invalid ID must return ok:false');
  assert.ok(badBatchBody.failed.some(f => f.id === 'INVALID-ID-999'));
  const afterBadState = (await api('GET', '/api/state')).data;
  assert.ok(afterBadState.conts.find(c => c.id === batch3[0]).stage === 1, 'Atomic failure must not mutate valid container');

  // Atomic batch claim of 3 containers
  const okBatchRes = await fetch(`${baseUrl}/api/driver/claim-batch`, {
    method: 'POST', headers: dHeaders, body: JSON.stringify({ driverName: 'Ravi Patil', container_ids: batch3 })
  });
  assert.equal(okBatchRes.status, 200);
  const okBatchBody = await okBatchRes.json();
  assert.equal(okBatchBody.claimed.length, 3, 'All 3 containers must be claimed');

  const dAudits = (await api('GET', '/api/auth/audit-logs')).data;
  for (const cid of batch3) {
    assert.ok(dAudits.some(l => l.action === 'CONTAINERS_CLAIMED' && l.resource === `CONTAINER:${cid}`), `Audit log expected for ${cid}`);
  }

  await feSandbox.refresh();
  const readyAfterClaim = feSandbox.D.conts.filter(c => c.direction !== 'export' && c.stage === 1 && !c.assigned_driver_name);
  assert.equal(readyAfterClaim.length, readyQueue.length - 3, 'Queue must shrink by 3');
  const driverHtml3 = feSandbox.V.driver();
  for (const cid of batch3) {
    assert.ok(driverHtml3.includes(cid), `Mission card must list ${cid}`);
  }
  assert.ok(driverHtml3.includes('Confirm all (3)'), 'Mission card must show Confirm all (3)');

  // Confirm all (3) -> advances all 3 from stage 2 -> 3 in one request
  const confAllRes = await fetch(`${baseUrl}/api/containers/move`, {
    method: 'POST', headers: dHeaders, body: JSON.stringify({ container_ids: batch3, advanceEach: true })
  });
  assert.equal(confAllRes.status, 200);
  const confAllBody = await confAllRes.json();
  assert.equal(confAllBody.containers.length, 3);
  assert.ok(confAllBody.containers.every(c => c.stage === 3), 'All 3 must now be In transit (stage 3)');

  // Confirm selected (1) -> delivers 1 (stage 4), leaves 2 in transit (stage 3)
  const confOneRes = await fetch(`${baseUrl}/api/containers/move`, {
    method: 'POST', headers: dHeaders, body: JSON.stringify({ container_ids: [batch3[0]], advanceEach: true })
  });
  assert.equal(confOneRes.status, 200);
  await feSandbox.refresh();
  const driverHtmlPartial = feSandbox.V.driver();
  assert.ok(driverHtmlPartial.includes('1 of 3 delivered'), 'Progress counter must show 1 of 3 delivered');
  assert.ok(driverHtmlPartial.includes('Confirm all (2)'), '2 containers must remain in batch');
  console.log('  PASS 11j. Driver Console atomic batch claim & confirm checks');

  // 11k. Backend normalizeContainerIds & payload compatibility checks
  await api('POST', '/api/admin/reset');
  const kLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'password123' });
  const kHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${kLogin.data.token}` };
  const kState = (await api('GET', '/api/state')).data;
  const kConts = kState.conts.filter(c => c.direction !== 'export' && c.stage === 1 && !c.assigned_driver_name).slice(0, 3);
  assert.equal(kConts.length, 3, 'Need 3 unclaimed stage 1 containers for 11k');

  for (const [idx, payload] of [
    [0, { container_ids: [kConts[0].id], driverName: 'Ravi Patil' }],
    [1, { ids: [kConts[1].id], driverName: 'Ravi Patil' }],
    [2, { id: kConts[2].id, driverName: 'Ravi Patil' }]
  ]) {
    const cr = await fetch(`${baseUrl}/api/containers/claim`, {
      method: 'POST', headers: kHeaders, body: JSON.stringify(payload)
    });
    assert.equal(cr.status, 200, `Claim with payload variant ${idx} must return 200`);
    const cb = await cr.json();
    assert.equal(cb.claimed.length, 1);
    assert.equal(cb.claimed[0].id, kConts[idx].id);

    const mr = await fetch(`${baseUrl}/api/containers/move`, {
      method: 'POST', headers: kHeaders, body: JSON.stringify({ ...payload, advanceEach: true })
    });
    assert.equal(mr.status, 200, `Move with payload variant ${idx} must return 200`);
    const mb = await mr.json();
    assert.equal(mb.containers.length, 1);
    assert.equal(mb.containers[0].stage, 3);
  }

  for (const ep of ['/api/containers/claim', '/api/driver/claim-batch', '/api/containers/move']) {
    const badReq = await fetch(`${baseUrl}${ep}`, {
      method: 'POST', headers: kHeaders, body: JSON.stringify({})
    });
    assert.equal(badReq.status, 400, `${ep} with empty body must return 400`);
    const badBody = await badReq.json();
    assert.ok(badBody.error && badBody.error.includes('container_ids') && badBody.error.includes('ids'), `${ep} error must list accepted field names, got: ${badBody.error}`);
  }
  console.log('  PASS 11k. Backend normalizeContainerIds & payload compatibility checks');

  // 11l. Real UI handler checks (batch claim 3, confirm all 3, confirm selected 1, per-row confirm, empty selection)
  await api('POST', '/api/admin/reset');
  await feSandbox.refresh();
  feSandbox.window.AUTH_TOKEN = kLogin.data.token;
  feSandbox.window.AUTH_USER = kLogin.data.user;
  feSandbox.window.ACTIVE_DRIVER_NAME = 'Ravi Patil';
  feSandbox.window.DRIVER_SELECTED_IDS = [];
  feSandbox.window.DRIVER_MISSION_SELECTED_IDS = [];
  feSandbox.window.DRIVER_BATCH_TOTAL = 0;

  const emptyDriverHtml = feSandbox.V.driver();
  assert.ok(emptyDriverHtml.includes('id="driver-bulk-claim-btn"') && emptyDriverHtml.includes('title="Select at least one container"'), 'Disabled bulk claim button must have tooltip');
  toasts.length = 0;
  await feSandbox.ACT.driverBulkClaim(null, makeMockEl('BUTTON'));
  assert.ok(toasts.some(t => t.includes('Select at least one container')), 'Empty driverBulkClaim must show toast and send no request');
  await feSandbox.ACT.driverConfirmSelected(null, makeMockEl('BUTTON'));
  assert.ok(toasts.some(t => t.includes('Select at least one container')), 'Empty driverConfirmSelected must show toast and send no request');

  const ui3 = feSandbox.D.conts.filter(c => c.direction !== 'export' && c.stage === 1 && !c.assigned_driver_name).slice(0, 3).map(c => c.id);
  feSandbox.window.DRIVER_SELECTED_IDS = [...ui3];
  await feSandbox.ACT.driverBulkClaim(null, makeMockEl('BUTTON'));
  assert.equal(feSandbox.D.conts.filter(c => ui3.includes(c.id) && c.stage === 2).length, 3, 'UI driverBulkClaim must claim all 3 to stage 2');

  await feSandbox.ACT.driverConfirmAll(ui3.join(','), makeMockEl('BUTTON'));
  assert.equal(feSandbox.D.conts.filter(c => ui3.includes(c.id) && c.stage === 3).length, 3, 'UI driverConfirmAll must advance all 3 to stage 3');

  feSandbox.window.DRIVER_MISSION_SELECTED_IDS = [ui3[0]];
  await feSandbox.ACT.driverConfirmSelected(null, makeMockEl('BUTTON'));
  assert.equal(feSandbox.D.conts.find(c => c.id === ui3[0]).stage, 4, 'UI driverConfirmSelected must deliver selected container to stage 4');

  await feSandbox.ACT.driverDeliver(ui3[1], makeMockEl('BUTTON'));
  assert.equal(feSandbox.D.conts.find(c => c.id === ui3[1]).stage, 4, 'UI driverDeliver must deliver single container to stage 4');
  console.log('  PASS 11l. Real UI handler batch & single Driver Console checks');

  // 11m. Frontend -> Backend API route coverage audit
  const feJsDir = path.resolve(__dirname, '../../frontend/js');
  const feJsFiles = fs.readdirSync(feJsDir).filter(f => f.endsWith('.js'));
  const discoveredApiCalls = [];
  for (const file of feJsFiles) {
    const src = fs.readFileSync(path.join(feJsDir, file), 'utf8');
    const re = /\b(?:api|API)\.(get|post|put|patch|delete)\s*\(\s*(['"`])(\/api\/[^'"`\s)]+)\2(?!\s*\+)/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      let apiPath = m[3].replace(/\$\{[^}]+\}/g, 'TEST_ID').split('?')[0];
      discoveredApiCalls.push({ file, method: m[1].toUpperCase(), path: apiPath });
    }
    const concatRe = /\b(?:api|API)\.(get|post|put|patch|delete)\s*\(\s*(['"])(\/api\/[^'"]+)\2\s*\+/g;
    while ((m = concatRe.exec(src)) !== null) {
      const rest = src.slice(m.index + m[0].length, m.index + m[0].length + 100);
      const tailMatch = rest.match(/\+\s*(['"])(\/[a-zA-Z0-9_-]+)\1/);
      const fullPath = (tailMatch ? `${m[3]}TEST_ID${tailMatch[2]}` : `${m[3]}TEST_ID`).split('?')[0];
      discoveredApiCalls.push({ file, method: m[1].toUpperCase(), path: fullPath });
    }
  }
  assert.ok(discoveredApiCalls.length >= 20, `Expected >=20 frontend API calls, found ${discoveredApiCalls.length}`);

  function matchExpressRoute(routerStack, method, reqPath, prefix = '') {
    for (const layer of routerStack || []) {
      if (layer.route) {
        const routePath = prefix + (layer.route.path === '/' ? '' : layer.route.path);
        const normRoute = routePath.replace(/\/+/g, '/');
        const paramRegex = new RegExp('^' + normRoute.replace(/:[^/]+/g, '[^/]+') + '/?$');
        if (paramRegex.test(reqPath) && layer.route.methods[method.toLowerCase()]) {
          return true;
        }
      } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
        const layerPrefix = layer.regexp && layer.regexp.source.includes('\\/api') ? '/api' : prefix;
        if (matchExpressRoute(layer.handle.stack, method, reqPath, layerPrefix)) return true;
      }
    }
    return false;
  }

  for (const call of discoveredApiCalls) {
    const matched = matchExpressRoute(app._router.stack, call.method, call.path);
    assert.ok(matched, `Frontend API call ${call.method} ${call.path} (${call.file}) has no matching backend Express route!`);
  }
  console.log(`  PASS 11m. Frontend -> Backend route coverage audit (${discoveredApiCalls.length} calls verified)`);

  // 11n. LLM Assistant (mocked, fallback, security, context cap, health)
  {
    const { llmService } = await import('../src/services/llmService.js');
    const { assistantService, buildPortContext } = await import('../src/services/assistantService.js');
    const savedEnv = {
      LLM_PROVIDER: process.env.LLM_PROVIDER,
      LLM_API_KEY: process.env.LLM_API_KEY,
      LLM_BASE_URL: process.env.LLM_BASE_URL,
      LLM_MODEL: process.env.LLM_MODEL,
      LLM_TIMEOUT_MS: process.env.LLM_TIMEOUT_MS,
      LLM_DAILY_CAP: process.env.LLM_DAILY_CAP
    };
    const fakeTestKey = 'gsk_MOCK_TEST_KEY_DO_NOT_LEAK_12345';

    try {
      const ctxStr = buildPortContext('Which berth is free?');
      assert.ok(ctxStr.length > 100 && ctxStr.length <= 9000, `Context length (${ctxStr.length}) must be within cap`);
      const ctxObj = JSON.parse(ctxStr);
      for (const field of ['terminal', 'kpis', 'berths', 'ships', 'cranes', 'trucks', 'drivers', 'warehouseBlocks', 'dispatches', 'openMaintenance', 'alerts', 'exportStatus']) {
        assert.ok(field in ctxObj, `Context missing expected field: ${field}`);
      }

      process.env.LLM_PROVIDER = 'groq';
      process.env.LLM_API_KEY = fakeTestKey;
      process.env.LLM_BASE_URL = 'https://mock.llm.local/v1';
      process.env.LLM_MODEL = 'mock-chat-model';
      process.env.LLM_TIMEOUT_MS = '1200';
      process.env.LLM_DAILY_CAP = '500';
      assistantService.clearCacheAndRateLimitsForTests();
      llmService.resetStateForTests();

      // 1) Mocked success
      llmService.setFetchImpl(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          model: 'mock-chat-model',
          choices: [{ message: { content: 'Berth B3 is Vacant and ready for the next ship.' } }]
        })
      }));
      const okRes = await api('POST', '/api/assistant', { question: 'Which berth is free right now?' });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.data.question, 'Which berth is free right now?');
      assert.equal(okRes.data.answer, 'Berth B3 is Vacant and ready for the next ship.');
      assert.equal(okRes.data.source, 'llm');
      assert.ok(!JSON.stringify(okRes.data).includes(fakeTestKey), 'API key must never appear in response');

      // 2) Fallback: no key
      assistantService.clearCacheAndRateLimitsForTests();
      process.env.LLM_API_KEY = '';
      const noKeyRes = await api('POST', '/api/assistant', { question: 'Which berth is free right now?' });
      assert.equal(noKeyRes.status, 200);
      assert.equal(noKeyRes.data.source, 'fallback');
      assert.ok(noKeyRes.data.answer && !noKeyRes.data.answer.toLowerCase().includes('error'));

      // 3) Fallback: timeout
      assistantService.clearCacheAndRateLimitsForTests();
      process.env.LLM_API_KEY = fakeTestKey;
      process.env.LLM_TIMEOUT_MS = '30';
      llmService.setFetchImpl(async (_url, opts) => new Promise((_resolve, reject) => {
        if (opts && opts.signal) {
          opts.signal.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }
      }));
      const toRes = await api('POST', '/api/assistant', { question: 'Which berth is free right now?' });
      assert.equal(toRes.status, 200);
      assert.equal(toRes.data.source, 'fallback');

      // 4) Fallback: 429 & 500 (with retry) & malformed JSON
      process.env.LLM_TIMEOUT_MS = '1200';
      for (const [label, handler] of [
        ['429', async () => ({ ok: false, status: 429, text: async () => 'rate limit' })],
        ['500', async () => ({ ok: false, status: 500, text: async () => 'server err' })],
        ['malformed', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Bad JSON'); } })]
      ]) {
        assistantService.clearCacheAndRateLimitsForTests();
        let calls = 0;
        llmService.setFetchImpl(async () => { calls++; return handler(); });
        const fbRes = await api('POST', '/api/assistant', { question: 'Any cranes idle?' });
        assert.equal(fbRes.status, 200, `${label} must fall back with HTTP 200`);
        assert.equal(fbRes.data.source, 'fallback', `${label} must return source=fallback`);
        assert.ok(fbRes.data.answer && !JSON.stringify(fbRes.data).includes(fakeTestKey), `${label} must not leak key`);
        if (label === '429' || label === '500') {
          assert.ok(calls >= 1, `${label} attempted fetch`);
        }
      }

      // 5) Admin-only health endpoint & no key in response
      const unauthHealth = await api('GET', '/api/assistant/health');
      assert.ok(unauthHealth.status === 401 || unauthHealth.status === 403, 'Assistant health must require admin auth');
      const adminLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'password123' });
      const adminHealthRes = await fetch(`${baseUrl}/api/assistant/health`, {
        headers: { Authorization: `Bearer ${adminLogin.data.token}` }
      });
      assert.equal(adminHealthRes.status, 200);
      const adminHealth = await adminHealthRes.json();
      assert.equal(typeof adminHealth.configured, 'boolean');
      assert.ok(adminHealth.startedAt, 'Health must include startedAt');
      assert.ok(!JSON.stringify(adminHealth).includes(fakeTestKey), 'Health must never expose key');

      // 6) Grep assertion: no real gsk_ key in any source/frontend/test file
      const scanRoots = [
        path.resolve(__dirname, '../src'),
        path.resolve(__dirname, '../../frontend'),
        path.resolve(__dirname)
      ];
      const realKeyRegex = /gsk_[A-Za-z0-9]{25,}/;
      function walkAndScan(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === 'data') continue;
            walkAndScan(full);
          } else if (/\.(js|html|css|json|md|example)$/i.test(entry.name)) {
            const text = fs.readFileSync(full, 'utf8');
            assert.ok(!realKeyRegex.test(text), `Secret key pattern found in ${full}`);
          }
        }
      }
      for (const root of scanRoots) walkAndScan(root);
      console.log('  PASS 11n. LLM Assistant mocked, fallback, health, context cap & secret-leak checks');
    } finally {
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      llmService.resetStateForTests();
      assistantService.clearCacheAndRateLimitsForTests();
    }
  }

  // 12. Reset and reseed
  r = await api('POST', '/api/admin/reset');
  assert.equal(r.status, 200);
  assertInvariants('12. reset and reseed');

  // Also verify /api/health, /api/actions, /api/impact
  const health = await api('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'OK');
  assert.ok(health.data.startedAt, '/api/health must expose startedAt timestamp');

  const actions = await api('GET', '/api/actions');
  assert.equal(actions.status, 200);
  assert.ok(Array.isArray(actions.data) && actions.data.length > 0);

  const impact = await api('GET', '/api/impact');
  assert.equal(impact.status, 200);
  assert.ok(Array.isArray(impact.data.rows) && impact.data.rows.length === 5);

  console.log('ALL SMOKE TESTS PASSED!');
} finally {
  server.close();
  closeDatabase();
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  if (fs.existsSync(tempDbPath + '-wal')) fs.unlinkSync(tempDbPath + '-wal');
  if (fs.existsSync(tempDbPath + '-shm')) fs.unlinkSync(tempDbPath + '-shm');
}
