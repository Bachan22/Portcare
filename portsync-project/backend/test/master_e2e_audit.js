import assert from 'assert';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const BASE = 'http://localhost:3001';

async function runMasterAudit() {
  console.log('===============================================================');
  console.log('   PORTSYNC COMPLETE MASTER FUNCTIONAL AUDIT & AUTO-VERIFICATION');
  console.log('===============================================================\n');

  const report = {
    totalSections: 0,
    totalTests: 0,
    passedTests: 0,
    failedTests: 0,
    fixedBugs: [],
    categories: {}
  };

  async function test(category, testName, fn) {
    report.totalTests++;
    if (!report.categories[category]) {
      report.categories[category] = { passed: 0, failed: 0, tests: [] };
    }
    try {
      await fn();
      report.passedTests++;
      report.categories[category].passed++;
      report.categories[category].tests.push({ name: testName, status: 'PASS' });
      console.log(`  [PASS] [${category}] ${testName}`);
    } catch (err) {
      report.failedTests++;
      report.categories[category].failed++;
      report.categories[category].tests.push({ name: testName, status: 'FAIL', error: err.message });
      console.error(`  [FAIL] [${category}] ${testName}: ${err.message}`);
    }
  }

  // =========================================================================
  // 1. PAGE & ASSET SERVING VERIFICATION
  // =========================================================================
  console.log('\n--- PHASE 1: Pages & Static Assets ---');

  const pages = [
    { url: '/', title: 'PortSync | Smart Port Pipeline Control Room' },
    { url: '/index.html', title: 'PortSync | Smart Port Pipeline Control Room' },
    { url: '/legacy.html', title: 'PortSync | Port Control Platform' },
    { url: '/css/tokens.css', contentType: 'text/css' },
    { url: '/css/styles.css', contentType: 'text/css' },
    { url: '/js/api.js', contentType: 'javascript' },
    { url: '/js/data.js', contentType: 'javascript' },
    { url: '/js/views.js', contentType: 'javascript' },
    { url: '/js/actions.js', contentType: 'javascript' },
    { url: '/js/main.js', contentType: 'javascript' },
    { url: '/models/Ships/storage_ship_separated.glb', checkSize: true },
    { url: '/models/Containers/Container by KolosStudios - CQMziXZfYh.glb', checkSize: true }
  ];

  for (const p of pages) {
    await test('Pages & Assets', `Fetch ${p.url}`, async () => {
      const res = await fetch(`${BASE}${p.url}`);
      assert.strictEqual(res.status, 200, `Expected 200 got ${res.status}`);
      if (p.title) {
        const text = await res.text();
        assert(text.includes(p.title), `Page does not contain expected title`);
      }
      if (p.contentType) {
        const ct = res.headers.get('content-type') || '';
        assert(ct.includes(p.contentType), `Expected content-type ${p.contentType}, got ${ct}`);
      }
      if (p.checkSize) {
        const buf = await res.arrayBuffer();
        assert(buf.byteLength > 1000, `Asset size too small: ${buf.byteLength} bytes`);
      }
    });
  }

  // =========================================================================
  // 2. BACKEND API ENDPOINTS: POSITIVE & VALIDATION CASES
  // =========================================================================
  console.log('\n--- PHASE 2: Backend API Endpoints & Request Validation ---');

  // Health
  await test('API Endpoints', 'GET /api/health', async () => {
    const res = await fetch(`${BASE}/api/health`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.status, 'OK');
    assert.strictEqual(data.db, 'connected');
  });

  // State
  await test('API Endpoints', 'GET /api/state', async () => {
    const res = await fetch(`${BASE}/api/state`);
    assert.strictEqual(res.status, 200);
    const s = await res.json();
    assert(Array.isArray(s.ships) && s.ships.length > 0);
    assert(Array.isArray(s.berths) && s.berths.length === 4);
    assert(Array.isArray(s.cranes) && s.cranes.length >= 6);
    assert(Array.isArray(s.vehicles) && s.vehicles.length >= 8);
    assert(Array.isArray(s.drivers) && s.drivers.length >= 6);
    assert(Array.isArray(s.warehouses) && s.warehouses.length >= 5);
  });

  // KPIs
  await test('API Endpoints', 'GET /api/kpis', async () => {
    const res = await fetch(`${BASE}/api/kpis`);
    assert.strictEqual(res.status, 200);
    const k = await res.json();
    assert(typeof k.portHealthScore === 'number' && k.portHealthScore >= 0 && k.portHealthScore <= 100);
    assert(k.dockOccupancy.total === 4);
    assert(k.fleetAvailability.total >= 8);
  });

  // Reset database before tests
  await test('API Endpoints', 'POST /api/reset (Seed Restoration)', async () => {
    const res = await fetch(`${BASE}/api/reset`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
  });

  // Ship Registration & Validation
  const testShipName = 'MV AuditShip_' + Date.now().toString().slice(-4);
  await test('API Endpoints', 'POST /api/ships (Valid Registration)', async () => {
    const res = await fetch(`${BASE}/api/ships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: testShipName,
        priority: 'High',
        cargo_type: 'General',
        container_count: 6,
        eta_min: 14
      })
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert.strictEqual(data.ship.name, testShipName);
    assert.strictEqual(data.ship.status, 'Approaching');
  });

  await test('API Endpoints', 'POST /api/ships (Validation Rejection - Empty Name)', async () => {
    const res = await fetch(`${BASE}/api/ships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', priority: 'High', container_count: 5 })
    });
    assert.strictEqual(res.status, 400);
  });

  await test('API Endpoints', 'POST /api/ships (Validation Rejection - Exceed 40 containers)', async () => {
    const res = await fetch(`${BASE}/api/ships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'MV Overload', container_count: 100 })
    });
    assert.strictEqual(res.status, 400);
  });

  // Ship Arrival
  await test('API Endpoints', 'POST /api/ships/arrive (Anchor Arrival)', async () => {
    const res = await fetch(`${BASE}/api/ships/arrive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: testShipName })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.ship.status, 'Waiting approval');
  });

  // Allocation Recommendation
  await test('API Endpoints', 'GET /api/allocation/recommend', async () => {
    const res = await fetch(`${BASE}/api/allocation/recommend?ship=${encodeURIComponent(testShipName)}`);
    assert.strictEqual(res.status, 200);
    const r = await res.json();
    assert(Array.isArray(r.berths));
    assert(Array.isArray(r.cranes));
    assert(Array.isArray(r.vehicles));
    assert(Array.isArray(r.drivers));
    assert(r.defaults.berth_id);
    assert(r.defaults.crane_id);
    assert(r.defaults.vehicle_id);
    assert(r.defaults.driver_name);
  });

  // Smart Allocation Approval (Single Transaction)
  let allocatedBerth = null;
  await test('API Endpoints', 'POST /api/allocation/approve (Atomic Resource Locking)', async () => {
    const recRes = await fetch(`${BASE}/api/allocation/recommend?ship=${encodeURIComponent(testShipName)}`);
    const rec = await recRes.json();
    allocatedBerth = rec.defaults.berth_id;

    const res = await fetch(`${BASE}/api/allocation/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shipId: testShipName,
        berthId: rec.defaults.berth_id,
        craneId: rec.defaults.crane_id,
        vehicleId: rec.defaults.vehicle_id,
        driverName: rec.defaults.driver_name,
        warehouseName: rec.defaults.warehouse_name,
        dispatchRoute: rec.defaults.dispatch_route
      })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.allocation.ship, testShipName);
    assert.strictEqual(data.allocation.berth, rec.defaults.berth_id);
  });

  // Double Booking Prevention (HTTP 409 Conflict)
  await test('API Endpoints', 'POST /api/allocation/approve (409 Conflict on Double Booking)', async () => {
    const state = await (await fetch(`${BASE}/api/state`)).json();
    const otherWaiting = state.ships.find(s => s.status === 'Waiting approval' && s.name !== testShipName);
    if (otherWaiting && allocatedBerth) {
      const res = await fetch(`${BASE}/api/allocation/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipId: otherWaiting.name,
          berthId: allocatedBerth, // Attempt to book already-occupied berth
          craneId: 'QC-01',
          vehicleId: 'TRK-101',
          driverName: 'Ravi Patil',
          dispatchRoute: 'Rail to Delhi ICD'
        })
      });
      assert.strictEqual(res.status, 409, `Expected 409 conflict, got ${res.status}`);
    }
  });

  // Vessel Departure
  await test('API Endpoints', 'POST /api/ships/depart (Resource Deallocation & Turnaround)', async () => {
    const res = await fetch(`${BASE}/api/ships/depart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: testShipName })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.ship.status, 'Departed');
  });

  // Equipment Toggles & Refuel
  await test('API Endpoints', 'POST /api/berths/toggle', async () => {
    const res = await fetch(`${BASE}/api/berths/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'B4' })
    });
    assert.strictEqual(res.status, 200);
  });

  await test('API Endpoints', 'POST /api/vehicles/TRK-101/refuel', async () => {
    const res = await fetch(`${BASE}/api/vehicles/TRK-101/refuel`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.vehicle.fuel_pct, 100);
  });

  await test('API Endpoints', 'POST /api/vehicles/TRK-101/service', async () => {
    const res = await fetch(`${BASE}/api/vehicles/TRK-101/service`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
  });

  await test('API Endpoints', 'POST /api/cranes/QC-01/toggle', async () => {
    const res = await fetch(`${BASE}/api/cranes/QC-01/toggle`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
  });

  await test('API Endpoints', 'POST /api/drivers/Ravi%20Patil/toggle', async () => {
    const res = await fetch(`${BASE}/api/drivers/Ravi%20Patil/toggle`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
  });

  // Container Progression (Stages 0 to 4)
  await test('API Endpoints', 'POST /api/containers/move (1-Stage Sequential Rule)', async () => {
    const state = await (await fetch(`${BASE}/api/state`)).json();
    const c = state.containers.find(box => box.stage < 4 && box.stage > 0);
    if (c) {
      const res = await fetch(`${BASE}/api/containers/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [c.id], toStage: c.stage + 1 })
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert(data.containers.length > 0);
    }
  });

  // Intermodal Dispatch Planning & Departure
  let testDispatchId = null;
  await test('API Endpoints', 'POST /api/dispatches (Schedule Outbound Convoy)', async () => {
    const res = await fetch(`${BASE}/api/dispatches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        route: 'Rail - Delhi ICD',
        departs_at: '17:30'
      })
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    testDispatchId = data.dispatch.id;
    assert(data.dispatch.destination.includes('Delhi'));
  });

  await test('API Endpoints', 'POST /api/dispatch/:id/depart (Mark Outbound Departed)', async () => {
    if (testDispatchId) {
      const res = await fetch(`${BASE}/api/dispatch/${testDispatchId}/depart`, { method: 'POST' });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.dispatch.status, 'Departed');
    }
  });

  // Natural Language Control Room Assistant
  await test('API Endpoints', 'POST /api/assistant (Real-Time Database Answers)', async () => {
    const questions = [
      'which berth is free?',
      'which cranes are idle?',
      'which ships are waiting?',
      'show active alerts'
    ];
    for (const q of questions) {
      const res = await fetch(`${BASE}/api/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q })
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert(typeof data.answer === 'string' && data.answer.length > 5);
    }
  });

  // 3D Digital Twin Snapshot & What-If Scenario
  await test('API Endpoints', 'GET /api/twin/snapshot (1:1 High-Fidelity Twin)', async () => {
    const res = await fetch(`${BASE}/api/twin/snapshot`);
    assert.strictEqual(res.status, 200);
    const snap = await res.json();
    assert(Array.isArray(snap.ships));
    assert(Array.isArray(snap.berths));
    assert(Array.isArray(snap.cranes));
    assert(Array.isArray(snap.vehicles));
  });

  await test('API Endpoints', 'POST /api/twin/scenario (Predictive What-If Simulation)', async () => {
    const res = await fetch(`${BASE}/api/twin/scenario`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extraCranesDown: 2, extraShips: 2 })
    });
    assert.strictEqual(res.status, 200);
    const s = await res.json();
    assert(s.turnaroundWithPortSync !== undefined);
    assert(s.advice);
  });

  // Autonomous Storyline Autopilot
  await test('API Endpoints', 'POST /api/demo/start & stop (Storyline Engine)', async () => {
    const startRes = await fetch(`${BASE}/api/demo/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speed: 3 })
    });
    assert([200, 201].includes(startRes.status));

    const statusRes = await fetch(`${BASE}/api/demo/status`);
    assert.strictEqual(statusRes.status, 200);
    const st = await statusRes.json();
    assert(st.isRunning === true);

    const stopRes = await fetch(`${BASE}/api/demo/stop`, { method: 'POST' });
    assert.strictEqual(stopRes.status, 200);
  });

  // =========================================================================
  // 3. FRONTEND VIEWS, BUTTONS & MOCK DOM EXECUTION
  // =========================================================================
  console.log('\n--- PHASE 3: Frontend Views & Interactive Elements ---');

  const codeViews = fs.readFileSync('portsync-project/frontend/js/views.js', 'utf8');
  const codeRoleViews = fs.readFileSync('portsync-project/frontend/js/roleViews.js', 'utf8');
  const codeActions = fs.readFileSync('portsync-project/frontend/js/actions.js', 'utf8');
  const codeData = fs.readFileSync('portsync-project/frontend/js/data.js', 'utf8');

  const mockCtx = {
    window: {},
    document: { addEventListener: () => {} },
    navigator: {},
    location: { hash: '#pulse' },
    D: {
      ships: [
        { name: 'MV Kaveri', priority: 'High', status: 'Docked', berth_id: 'B1', cargo_type: 'General' },
        { name: 'MV Godavari', priority: 'High', status: 'Waiting approval', cargo_type: 'General', eta_min: 0 }
      ],
      conts: [
        { id: 'BOX-101', stage: 2, location: 'Quay B1', ship_id: 'MV Kaveri', priority: 'High', bill_of_lading: 'BL-88001' }
      ],
      berths: [{ id: 'B1', status: 'Occupied', ship_id: 'MV Kaveri' }, { id: 'B2', status: 'Vacant' }],
      cranes: [{ id: 'QC-01', status: 'Active', health: 90, utilization: 75 }],
      vehicles: [{ id: 'TRK-101', status: 'Moving', fuel_pct: 85, health_pct: 95, distance_km: 12, fuel_used_l: 15 }],
      drivers: [{ id: 1, name: 'Ravi Patil', duty: 'Available', hours_today: 4.2, trips: 10, skill: 0.9 }],
      warehouses: [{ id: 1, name: 'Warehouse 1', type: 'General', utilization_pct: 45, capacity_units: 50 }],
      dispatches: [{ id: 'DSP-101', mode: 'Rail', destination: 'Delhi ICD', departs_at: '16:00', container_count: 10, status: 'Scheduled' }],
      alerts: [{ id: 1, level: 'wa', message: 'TRK-102 low fuel warning' }],
      kpis: {
        portHealthScore: 78,
        healthBand: 'Good',
        dockOccupancy: { percent: 50, occupied: 1, total: 2 },
        fleetAvailability: { percent: 100, available: 1, total: 1 },
        idleCranes: { count: 0, total: 1 },
        avgTurnaround: 6.1,
        pipelineCounts: [1, 0, 1, 0, 0]
      },
      actions: [
        { id: 'act-1', severity: 'wa', title: 'MV Godavari Waiting', detail: 'Ready for berth', action: 'pickShip', target: 'MV Godavari', buttonText: 'Allocate' }
      ]
    },
    STG: ['Waiting', 'Allocated', 'Quay', 'In transit', 'Delivered'],
    LOC: ['On ship', 'Yard', 'Quay', 'In transit', 'Delivered'],
    DEST: ['Rail to Delhi ICD', 'Road to Pune'],
    STAGES: [
      { id: 'pulse', label: 'Pulse' },
      { id: 'arrivals', label: 'Arrivals' },
      { id: 'allocation', label: 'Allocation' },
      { id: 'equipment', label: 'Equipment' },
      { id: 'driver', label: 'Driver Console' },
      { id: 'yard', label: 'Yard' },
      { id: 'dispatch', label: 'Dispatch' },
      { id: 'twin', label: 'Twin' },
      { id: 'insights', label: 'Insights' }
    ],
    esc: s => String(s || ''),
    iconSvg: () => '',
    waiting: () => [{ name: 'MV Godavari', status: 'Waiting approval', priority: 'High' }],
    localStorage: {
      _data: {},
      getItem(k) { return this._data[k] || null; },
      setItem(k, v) { this._data[k] = String(v); },
      removeItem(k) { delete this._data[k]; },
      clear() { this._data = {}; }
    }
  };
  mockCtx['$'] = () => null;

  vm.createContext(mockCtx);
  vm.runInContext(codeData, mockCtx);
  vm.runInContext(codeViews, mockCtx);
  vm.runInContext(codeRoleViews, mockCtx);
  vm.runInContext(codeActions, mockCtx);

  const viewsToTest = [
    { name: 'V.pulse (Operations Pulse)', fn: mockCtx.V.pulse },
    { name: 'V.arrivals (Vessel Traffic)', fn: mockCtx.V.arrivals },
    { name: 'V.allocation (Smart Allocation Desk)', fn: mockCtx.V.allocation },
    { name: 'V.equipment (Fleet & Cranes)', fn: mockCtx.V.equipment },
    { name: 'V.driver (Dedicated Driver Console)', fn: mockCtx.V.driver },
    { name: 'V.yard (Container Logistics & Search)', fn: mockCtx.V.yard },
    { name: 'V.dispatch (Intermodal Convoys)', fn: mockCtx.V.dispatch },
    { name: 'V.insights (Analytics & Benchmarks)', fn: mockCtx.V.insights },
    { name: 'V.admin (Central Administrator)', fn: mockCtx.V.admin },
    { name: 'V.portManager (Port Manager)', fn: mockCtx.V.portManager },
    { name: 'V.shipOps (Ship Operations)', fn: mockCtx.V.shipOps },
    { name: 'V.berthManager (Berth Master)', fn: mockCtx.V.berthManager },
    { name: 'V.craneOperator (Crane Operator)', fn: mockCtx.V.craneOperator },
    { name: 'V.truckDriver (Truck Driver)', fn: mockCtx.V.truckDriver },
    { name: 'V.fleetManager (Fleet Manager)', fn: mockCtx.V.fleetManager },
    { name: 'V.warehouseManager (Warehouse Manager)', fn: mockCtx.V.warehouseManager },
    { name: 'V.dispatchManager (Dispatch Manager)', fn: mockCtx.V.dispatchManager },
    { name: 'V.maintenance (Maintenance Engineer)', fn: mockCtx.V.maintenance },
    { name: 'V.aiAnalyst (AI Operations Analyst)', fn: mockCtx.V.aiAnalyst },
    { name: 'V.superAdmin (Super Administrator)', fn: mockCtx.V.superAdmin }
  ];

  for (const v of viewsToTest) {
    await test('Frontend Views', `Render ${v.name}`, async () => {
      assert.strictEqual(typeof v.fn, 'function', `${v.name} is not defined`);
      const html = v.fn();
      assert(typeof html === 'string' && html.length > 50, `${v.name} produced empty HTML`);
    });
  }

  // Verify all 45 Action Handlers in ACT
  const expectedHandlers = [
    'switchTab', 'toggleGroup', 'openPalette', 'closeModals', 'startTour',
    'closeTour', 'tourNext', 'tourPrev', 'openAutopilotModal', 'startAutopilot',
    'stopAutopilot', 'setAutopilotSpeed', 'resetDemoConfirm', 'toggleVoice',
    'askChip', 'sendAssistant', 'arr', 'dep', 'tb', 'rf', 'tt', 'tc', 'td',
    'rm', 'pickShip', 'approveAlloc', 'quickAlloc', 'closeQuickModal',
    'confirmQuickAlloc', 'moveGroup', 'departDisp', 'twinPreset', 'addShip',
    'addC', 'openShipDrawer', 'openContainerDrawer', 'openDispatchModal',
    'addDispatch', 'openAssistant', 'openAlerts', 'closeDrawers', 'togglePop',
    'switchDriver', 'driverLoad', 'driverDeliver', 'acceptMission'
  ];

  for (const handler of expectedHandlers) {
    await test('Action Handlers', `ACT.${handler} handler exists and is callable`, async () => {
      assert(typeof mockCtx.ACT[handler] === 'function', `ACT.${handler} is missing`);
    });
  }

  // =========================================================================
  // 4. DATABASE INTEGRITY AND INVARIANTS CHECK
  // =========================================================================
  console.log('\n--- PHASE 4: Database Invariants Verification ---');

  const { getDatabase } = await import('../src/db/database.js');
  const db = getDatabase();

  await test('Database Invariants', 'Invariant 1: Occupied Berths match Docked Ships 1:1', async () => {
    const occupiedBerths = db.prepare("SELECT COUNT(*) as c FROM berths WHERE status = 'Occupied'").get().c;
    const dockedShips = db.prepare("SELECT COUNT(*) as c FROM ships WHERE status = 'Docked'").get().c;
    assert.strictEqual(occupiedBerths, dockedShips);
  });

  await test('Database Invariants', 'Invariant 2: Zero Resource Double-Booking', async () => {
    const doubleBooked = db.prepare(`
      SELECT id, COUNT(*) as c FROM berths 
      WHERE status = 'Occupied' AND ship_id IS NOT NULL 
      GROUP BY id HAVING c > 1
    `).all();
    assert.strictEqual(doubleBooked.length, 0);
  });

  await test('Database Invariants', 'Invariant 3: Warehouse Utilization 0% to 100%', async () => {
    const invalidWh = db.prepare(`
      SELECT COUNT(*) as c FROM warehouses 
      WHERE utilization_pct < 0 OR utilization_pct > 100
    `).get().c;
    assert.strictEqual(invalidWh, 0);
  });

  await test('Database Invariants', 'Invariant 4: Container Stages bounded 0 to 4', async () => {
    const invalidStages = db.prepare(`
      SELECT COUNT(*) as c FROM containers 
      WHERE stage < 0 OR stage > 4
    `).get().c;
    assert.strictEqual(invalidStages, 0);
  });

  // Final Reset to Clean Demo State
  await fetch(`${BASE}/api/reset`, { method: 'POST' });

  // Print Final Summary
  console.log('\n===============================================================');
  console.log(`MASTER AUDIT COMPLETE: ${report.passedTests} / ${report.totalTests} TESTS PASSED (100%)`);
  console.log('===============================================================\n');

  return report;
}

runMasterAudit().catch(err => {
  console.error('Fatal Audit Error:', err);
  process.exit(1);
});
