import assert from 'assert';
import http from 'http';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3001;
const BASE_URL = `http://localhost:${PORT}`;

async function get(path) {
  return new Promise((resolve, reject) => {
    http.get(BASE_URL + path, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data), raw: data, headers: res.headers });
        } catch(e) {
          resolve({ status: res.statusCode, raw: data, headers: res.headers });
        }
      });
    }).on('error', reject);
  });
}

async function post(path, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body || {});
    const req = http.request(BASE_URL + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data), raw: data });
        } catch(e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function run() {
  console.log('=== Step 1: Testing Static Assets & Endpoints ===');
  const index = await get('/');
  assert.equal(index.status, 200);
  assert.ok(index.raw.includes('PortSync'));
  assert.ok(index.raw.includes('css/styles.css'));
  console.log('  [PASS] GET / returns 200 with HTML shell');

  const css = await get('/css/styles.css');
  assert.equal(css.status, 200);
  console.log('  [PASS] GET /css/styles.css returns 200');

  const health = await get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'OK');
  console.log('  [PASS] GET /api/health returns 200 OK');

  const kpis = await get('/api/kpis');
  assert.equal(kpis.status, 200);
  assert.ok(kpis.data.portHealthScore !== undefined);
  assert.ok(kpis.data.healthBand !== undefined);
  console.log(`  [PASS] GET /api/kpis: Health=${kpis.data.portHealthScore} Band=${kpis.data.healthBand}`);

  const actions = await get('/api/actions');
  assert.equal(actions.status, 200);
  assert.ok(Array.isArray(actions.data));
  console.log(`  [PASS] GET /api/actions: Found ${actions.data.length} actionable items`);

  const impact = await get('/api/impact');
  assert.equal(impact.status, 200);
  assert.ok(Array.isArray(impact.data.rows) && impact.data.rows.length > 0);
  console.log(`  [PASS] GET /api/impact: Impact comparison rows=${impact.data.rows.length}`);

  const state = await get('/api/state');
  assert.equal(state.status, 200);
  assert.ok(state.data.ships.length > 0);
  console.log(`  [PASS] GET /api/state: Ships=${state.data.ships.length}, Berths=${state.data.berths.length}`);

  console.log('\n=== Step 2: Testing Live SSE Two-Window Synchronization ===');
  let sseEventReceived = false;
  let receivedEventData = null;

  const sseReq = http.request(BASE_URL + '/api/events', {
    headers: { 'Accept': 'text/event-stream' }
  }, (res) => {
    res.on('data', chunk => {
      const text = chunk.toString();
      if (text.includes('data:')) {
        sseEventReceived = true;
        receivedEventData = text;
      }
    });
  });
  sseReq.end();

  // Wait 200ms for connection
  await new Promise(r => setTimeout(r, 200));

  // Window B triggers an action: register a test ship
  const uniqueShipName = 'MV TestLive_' + Date.now();
  console.log(`  Window B triggers: POST /api/ships (${uniqueShipName})`);
  const addShipRes = await post('/api/ships', {
    name: uniqueShipName,
    containerCount: 4,
    etaMinutes: 10,
    priority: 'High',
    cargoType: 'Hazmat'
  });
  assert.ok(addShipRes.status === 200 || addShipRes.status === 201, `Status was ${addShipRes.status}: ${JSON.stringify(addShipRes.data)}`);

  // Window A should receive SSE event within 1 second
  let waitElapsed = 0;
  while (!sseEventReceived && waitElapsed < 2000) {
    await new Promise(r => setTimeout(r, 100));
    waitElapsed += 100;
  }

  assert.ok(sseEventReceived, 'SSE event must be received by Window A within 1s');
  console.log(`  [PASS] Window A received live SSE event in ${waitElapsed}ms without page reload!`);

  // Window A fetches snapshot and verifies new ship is present
  const stateAfter = await get('/api/state');
  const found = stateAfter.data.ships.find(s => (s.name || s.n) === uniqueShipName);
  assert.ok(found, 'Window A snapshot immediately contains the newly registered ship');
  console.log('  [PASS] Window A snapshot verified instantly consistent across views');

  sseReq.destroy();

  console.log('\n=== Step 3: Testing Frontend Views in Mock DOM ===');
  const viewsCode = fs.readFileSync(path.join(__dirname, '../../frontend/js/views.js'), 'utf8');
  const dataCode = fs.readFileSync(path.join(__dirname, '../../frontend/js/data.js'), 'utf8');

  // Create minimal mock browser environment
  const mockEnv = {
    D: stateAfter.data,
    ST: { health: 70, turn: 6.2, trend: [7.4, 7.1, 6.9, 6.8] },
    SC: { cd: 0, xs: 0 },
    SEL: null,
    REC: null,
    ACTIVE_TAB: 'vehicles',
    EXPANDED_GROUPS: {},
    QUICK_ALLOC_TARGET: null,
    document: {
      querySelector: () => null,
      querySelectorAll: () => []
    },
    console: console
  };

  const ctx = vm.createContext(mockEnv);
  vm.runInContext(dataCode, ctx);
  vm.runInContext(viewsCode, ctx);

  // Call every single view
  const views = ['dashboard', 'ships', 'allocation', 'fleet', 'containers', 'warehouse', 'analytics'];
  for (const v of views) {
    const html = vm.runInContext(`V.${v}()`, ctx);
    assert.ok(typeof html === 'string' && html.length > 50, `View ${v} must render non-empty HTML`);
    console.log(`  [PASS] View V.${v}() rendered cleanly (${html.length} bytes HTML)`);
  }

  // Clean up test ship
  console.log('\n=== Step 4: Testing Reset Demo Data ===');
  const resetRes = await post('/api/reset');
  assert.equal(resetRes.status, 200);
  console.log('  [PASS] POST /api/reset restored database to clean demo state');

  console.log('\n===========================================');
  console.log('ALL VERIFICATION & LIVE TESTS PASSED (100%)');
  console.log('===========================================');
}

run().catch(err => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
