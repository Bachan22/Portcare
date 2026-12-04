import assert from 'node:assert';

const BASE = 'http://localhost:3001';

async function testAll() {
  const results = [];

  async function check(name, fn) {
    try {
      await fn();
      results.push({ name, status: 'PASS' });
      console.log(`[PASS] ${name}`);
    } catch (e) {
      results.push({ name, status: 'FAIL', error: e.message });
      console.error(`[FAIL] ${name}: ${e.message}`);
    }
  }

  // 1. GET /api/state
  await check('GET /api/state', async () => {
    const res = await fetch(`${BASE}/api/state`);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert(Array.isArray(json.ships));
    assert(Array.isArray(json.containers));
    assert(Array.isArray(json.berths));
    assert(Array.isArray(json.cranes));
    assert(Array.isArray(json.vehicles));
    assert(Array.isArray(json.drivers));
    assert(Array.isArray(json.warehouses));
    assert(Array.isArray(json.dispatches));
    assert(json.kpis);
  });

  // 2. GET /api/kpis
  await check('GET /api/kpis', async () => {
    const res = await fetch(`${BASE}/api/kpis`);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert(typeof json.portHealthScore === 'number');
    assert(json.dockOccupancy);
    assert(json.fleetAvailability);
  });

  // 3. GET /api/ships
  await check('GET /api/ships', async () => {
    const res = await fetch(`${BASE}/api/ships`);
    assert.strictEqual(res.status, 200);
  });

  // 4. POST /api/ships (Validation & Add)
  await check('POST /api/ships', async () => {
    const res = await fetch(`${BASE}/api/ships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'MV TestVessel' + Date.now(),
        priority: 'High',
        cargo_type: 'General',
        container_count: 5,
        eta_min: 10
      })
    });
    assert([200, 201].includes(res.status), `Expected 200/201 got ${res.status}`);
  });

  // 5. POST /api/ships/arrive
  await check('POST /api/ships/arrive', async () => {
    const res = await fetch(`${BASE}/api/ships/arrive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'MV Sutlej' })
    });
    assert([200, 400, 404].includes(res.status));
  });

  // 6. POST /api/berths/toggle
  await check('POST /api/berths/toggle', async () => {
    const res = await fetch(`${BASE}/api/berths/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'B4' })
    });
    assert.strictEqual(res.status, 200, `Expected 200 got ${res.status}`);
  });

  // 7. POST /api/vehicles/:id/refuel
  await check('POST /api/vehicles/TRK-101/refuel', async () => {
    const res = await fetch(`${BASE}/api/vehicles/TRK-101/refuel`, {
      method: 'POST'
    });
    assert.strictEqual(res.status, 200);
  });

  // 8. POST /api/vehicles/:id/service
  await check('POST /api/vehicles/TRK-101/service', async () => {
    const res = await fetch(`${BASE}/api/vehicles/TRK-101/service`, {
      method: 'POST'
    });
    assert.strictEqual(res.status, 200);
  });

  // 9. POST /api/cranes/:id/toggle
  await check('POST /api/cranes/QC-01/toggle', async () => {
    const res = await fetch(`${BASE}/api/cranes/QC-01/toggle`, {
      method: 'POST'
    });
    assert.strictEqual(res.status, 200);
  });

  // 10. POST /api/drivers/:id/toggle
  await check('POST /api/drivers/:id/toggle', async () => {
    const state = await (await fetch(`${BASE}/api/state`)).json();
    const d = state.drivers.find(drv => drv.duty !== 'On trip') || state.drivers[0];
    if (d) {
      const res = await fetch(`${BASE}/api/drivers/${encodeURIComponent(d.id || d.name)}/toggle`, {
        method: 'POST'
      });
      assert.strictEqual(res.status, 200, `Expected 200 got ${res.status}`);
    }
  });

  // 11. POST /api/containers/move
  await check('POST /api/containers/move', async () => {
    const state = await (await fetch(`${BASE}/api/state`)).json();
    const c = state.containers.find(con => con.stage < 4 && con.stage > 0);
    if (c) {
      const res = await fetch(`${BASE}/api/containers/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [c.id], toStage: c.stage + 1 })
      });
      assert.strictEqual(res.status, 200, `Expected 200 got ${res.status}`);
    }
  });

  // 12. POST /api/dispatch/:id/depart vs /api/dispatches/:id/depart
  await check('POST /api/dispatches/:id/depart', async () => {
    const state = await (await fetch(`${BASE}/api/state`)).json();
    const d = state.dispatches[0];
    if (d) {
      const res = await fetch(`${BASE}/api/dispatches/${d.id}/depart`, {
        method: 'POST'
      });
      assert([200, 400].includes(res.status));
    }
  });

  // 13. POST /api/dispatch/:id/depart (test singular URL currently called by actions.js)
  await check('POST /api/dispatch/:id/depart (singular route check)', async () => {
    const state = await (await fetch(`${BASE}/api/state`)).json();
    const d = state.dispatches[0];
    if (d) {
      const res = await fetch(`${BASE}/api/dispatch/${d.id}/depart`, {
        method: 'POST'
      });
      assert.strictEqual(res.status, 200, `Singular route returned ${res.status}`);
    }
  });

  // 14. POST /api/assistant
  await check('POST /api/assistant', async () => {
    const res = await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'which berth is free?' })
    });
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert(json.answer);
  });

  // 15. POST /api/twin/scenario
  await check('POST /api/twin/scenario', async () => {
    const res = await fetch(`${BASE}/api/twin/scenario`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extraCranesDown: 1, extraShips: 2 })
    });
    assert.strictEqual(res.status, 200);
  });

  // 16. POST /api/demo/start & stop
  await check('POST /api/demo/start & stop', async () => {
    const resStart = await fetch(`${BASE}/api/demo/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speed: 1 })
    });
    assert([200, 201].includes(resStart.status));
    const resStop = await fetch(`${BASE}/api/demo/stop`, {
      method: 'POST'
    });
    assert.strictEqual(resStop.status, 200);
  });

  // 17. POST /api/reset
  await check('POST /api/reset', async () => {
    const res = await fetch(`${BASE}/api/reset`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
  });

  console.log('\n--- FINAL SUMMARY ---');
  console.log(`Passed: ${results.filter(r => r.status === 'PASS').length}/${results.length}`);
  console.log(`Failed: ${results.filter(r => r.status === 'FAIL').length}/${results.length}`);
}

testAll();
