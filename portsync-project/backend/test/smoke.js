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

  r = await api('POST', '/api/ships/depart', { name: 'MV DepartSmoke' });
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
  const definedActs = new Set([...actionsJs.matchAll(/ACT\.([a-zA-Z0-9_]+)\s*=/g)].map(m => m[1]));
  const uiFiles = [
    path.join(feRoot, 'index.html'),
    path.join(feRoot, 'js/views.js'),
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
    r = await api('POST', '/api/ships/depart', { name: docked.name });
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

  // 12. Reset and reseed
  r = await api('POST', '/api/admin/reset');
  assert.equal(r.status, 200);
  assertInvariants('12. reset and reseed');

  // Also verify /api/health, /api/actions, /api/impact
  const health = await api('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'OK');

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
