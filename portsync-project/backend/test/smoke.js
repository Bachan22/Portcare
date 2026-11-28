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
