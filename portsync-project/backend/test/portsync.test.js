import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/server.js';
import { getDatabase, closeDatabase } from '../src/db/database.js';
import { reset } from '../src/db/reset.js';

test('PortSync Verification Suite - All 10 Scenarios', async (t) => {
  const db = getDatabase();
  reset(db);
  const app = createApp();

  await t.test('Initial State: GET /api/state and /api/kpis', async () => {
    const res = await request(app).get('/api/state');
    assert.equal(res.status, 200);
    assert.equal(res.body.ships.length, 5);
    assert.equal(res.body.berths.length, 4);
    assert.equal(res.body.cranes.length, 6);
    assert.equal(res.body.trucks.length, 8);
    assert.equal(res.body.drivers.length, 6);
    assert.equal(res.body.warehouses.length, 5);
    assert.ok(res.body.kpis);
    assert.ok(typeof res.body.kpis.portHealthScore === 'number' && res.body.kpis.portHealthScore > 0);
    assert.equal(res.body.kpis.dockOccupancy.percent, 50); // 2 of 4 berths
  });

  await t.test('Scenario 1: Add a ship (8 containers)', async () => {
    const res = await request(app)
      .post('/api/ships')
      .send({ name: 'MV Krishna', priority: 'High', cargo_type: 'General', container_count: 8, eta_min: 12 });
    assert.equal(res.status, 201);

    const state = (await request(app).get('/api/state')).body;

    // 1. Ships table has MV Krishna
    const ship = state.ships.find(s => s.name === 'MV Krishna');
    assert.ok(ship, 'Ship MV Krishna exists in ships table');
    assert.equal(ship.status, 'Approaching');

    // 2. Dashboard "Needs your action" / waiting ships list
    assert.ok(state.kpis.waitingShips.includes('MV Krishna'));
    assert.equal(state.kpis.shipsWaitingCount, 4); // 3 from seed (Godavari, Tapti, Sutlej) + Krishna

    // 3. Container board: 8 new Waiting queue (stage 0) chips
    const krishnaContainers = state.conts.filter(c => c.ship === 'MV Krishna');
    assert.equal(krishnaContainers.length, 8);
    krishnaContainers.forEach(c => {
      assert.equal(c.stage, 0);
      assert.equal(c.location, 'On ship');
    });

    // 4. Assistant ("which ships are waiting")
    const askRes = await request(app).post('/api/assistant').send({ question: 'which ships are waiting' });
    assert.equal(askRes.status, 200);
    assert.ok(askRes.body.answer.includes('MV Krishna'));

    // 5. Twin: one more queued ship
    const twin = (await request(app).get('/api/twin')).body;
    assert.ok(twin.queuedShips.some(s => s.name === 'MV Krishna'));
  });

  await t.test('Scenario 2: Approve allocation (single transaction)', async () => {
    // Initial state
    const preKpis = (await request(app).get('/api/kpis')).body;
    const initialOccupancy = preKpis.dockOccupancy.percent;
    const initialWarehouseUtil = (await request(app).get('/api/state')).body.warehouses.find(w => w.name === 'Warehouse W1').utilization_pct;

    // Approve allocation for MV Krishna to Berth B4
    const approveRes = await request(app)
      .post('/api/allocation/approve')
      .send({
        shipId: 'MV Krishna',
        berthId: 'B4',
        craneId: 'QC-04',
        vehicleId: 'TRK-101',
        driverName: 'Ravi Patil',
        warehouseName: 'Warehouse W1',
        dispatchRoute: 'Rail to Delhi ICD'
      });
    assert.equal(approveRes.status, 200);

    const state = (await request(app).get('/api/state')).body;

    // Ship becomes Docked
    const ship = state.ships.find(s => s.name === 'MV Krishna');
    assert.equal(ship.status, 'Docked');
    assert.equal(ship.berth_id, 'B4');

    // Berth becomes Occupied
    const berth = state.berths.find(b => b.id === 'B4');
    assert.equal(berth.status, 'Occupied');
    assert.equal(berth.ship_id, 'MV Krishna');

    // Dock occupancy % on Dashboard changes (3 of 4 = 75%)
    assert.equal(state.kpis.dockOccupancy.percent, 75);
    assert.notEqual(state.kpis.dockOccupancy.percent, initialOccupancy);

    // Crane, vehicle and driver statuses change on Fleet
    const crane = state.cranes.find(c => c.id === 'QC-04');
    assert.equal(crane.status, 'Active');

    const vehicle = state.trucks.find(v => v.id === 'TRK-101');
    assert.equal(vehicle.status, 'Loading');

    const driver = state.drivers.find(d => d.name === 'Ravi Patil');
    assert.equal(driver.duty, 'On trip');
    assert.equal(driver.trips, 10); // increased by 1

    // Containers move to Allocated (stage 1), location "Berth B4"
    const krishnaContainers = state.conts.filter(c => c.ship === 'MV Krishna');
    krishnaContainers.forEach(c => {
      assert.equal(c.stage, 1);
      assert.equal(c.location, 'Berth B4');
    });

    // Warehouse bar rises
    const warehouse = state.warehouses.find(w => w.name === 'Warehouse W1');
    assert.ok(warehouse.utilization_pct > initialWarehouseUtil);

    // A dispatch appears on Warehouse
    const newDispatch = state.dispatches.find(d => d.destination === 'Delhi ICD' && d.container_count === 8);
    assert.ok(newDispatch);
    assert.equal(newDispatch.status, 'Scheduled');

    // An alert appears
    assert.ok(state.alerts[0].message.includes('MV Krishna allocated to Berth B4'));

    // Sidebar badge drops (waiting ships decreased)
    assert.ok(!state.kpis.waitingShips.includes('MV Krishna'));

    // Twin shows the ship at the berth
    const twin = (await request(app).get('/api/twin')).body;
    assert.ok(twin.dockedShips.some(s => s.name === 'MV Krishna' && s.berth === 'B4'));
  });

  await t.test('Scenario 3: Depart ship', async () => {
    const departRes = await request(app).post('/api/ships/MV%20Krishna/depart');
    assert.equal(departRes.status, 200);

    const state = (await request(app).get('/api/state')).body;

    // Berth Vacant again
    const berth = state.berths.find(b => b.id === 'B4');
    assert.equal(berth.status, 'Vacant');
    assert.equal(berth.ship_id, null);

    // Resources released everywhere
    const crane = state.cranes.find(c => c.id === 'QC-04');
    assert.equal(crane.status, 'Idle');

    const vehicle = state.trucks.find(v => v.id === 'TRK-101');
    assert.equal(vehicle.status, 'Idle');

    const driver = state.drivers.find(d => d.name === 'Ravi Patil');
    assert.equal(driver.duty, 'Available');

    // Ship marked Departed
    const ship = state.ships.find(s => s.name === 'MV Krishna');
    assert.equal(ship.status, 'Departed');

    // Occupancy drops back to 50%
    assert.equal(state.kpis.dockOccupancy.percent, 50);
  });

  await t.test('Scenario 4: Crane to Maintenance', async () => {
    // QC-04 is currently Idle. Toggle to Maintenance
    const toggleRes = await request(app).post('/api/cranes/QC-04/toggle-service');
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.crane.status, 'Maintenance');

    const state = (await request(app).get('/api/state')).body;

    // Fleet view agrees
    const crane = state.cranes.find(c => c.id === 'QC-04');
    assert.equal(crane.status, 'Maintenance');

    // Idle-crane KPI reflects decrease (QC-03 and QC-05 are Idle)
    assert.equal(state.kpis.idleCranes.count, 2);

    // Recommendation lists exclude QC-04
    const rec = (await request(app).get('/api/allocation/recommend?ship=MV%20Godavari')).body;
    assert.ok(!rec.cranes.some(c => c.id === 'QC-04'));

    // Twin agrees
    const twin = (await request(app).get('/api/twin')).body;
    const twinCrane = twin.cranes.find(c => c.id === 'QC-04');
    assert.equal(twinCrane.status, 'Maintenance');
  });

  await t.test('Scenario 5: Driver off duty', async () => {
    // Ravi Patil is currently Available. Set off duty
    const toggleRes = await request(app).post('/api/drivers/Ravi%20Patil/toggle-duty');
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.driver.duty, 'Off duty');

    const state = (await request(app).get('/api/state')).body;

    // Availability reflected on Fleet
    const driver = state.drivers.find(d => d.name === 'Ravi Patil');
    assert.equal(driver.duty, 'Off duty');

    // Removed from recommendations
    const rec = (await request(app).get('/api/allocation/recommend?ship=MV%20Godavari')).body;
    assert.ok(!rec.drivers.some(d => d.name === 'Ravi Patil'));
  });

  await t.test('Scenario 6: Advance containers to Delivered', async () => {
    const conts = (await request(app).get('/api/containers')).body;
    const target = conts.find(c => c.stage < 4);
    assert.ok(target);

    let stage = target.stage;
    while (stage < 4) {
      const advRes = await request(app).post(`/api/containers/${target.id}/advance`);
      assert.equal(advRes.status, 200);
      stage = advRes.body.container.stage;
    }
    assert.equal(stage, 4);

    // Verify pipeline counts on Dashboard match Containers board
    const kpis = (await request(app).get('/api/kpis')).body;
    const allConts = (await request(app).get('/api/containers')).body;
    const deliveredCount = allConts.filter(c => c.stage === 4).length;
    assert.equal(kpis.pipelineCounts[4], deliveredCount);
  });

  await t.test('Scenario 7: Double booking prevention (409 conflict)', async () => {
    // B1 is Occupied by MV Kaveri
    const duplicateApprove = await request(app)
      .post('/api/allocation/approve')
      .send({
        shipId: 'MV Godavari',
        berthId: 'B1', // Already occupied!
        craneId: 'QC-05',
        vehicleId: 'TRK-103',
        driverName: 'Meera Nair',
        warehouseName: 'Warehouse W1',
        dispatchRoute: 'Road to Pune'
      });

    assert.equal(duplicateApprove.status, 409);
    assert.ok(duplicateApprove.body.error);
    assert.ok(duplicateApprove.body.error.toLowerCase().includes('not vacant'));

    // Confirm no data was corrupted
    const berthB1 = (await request(app).get('/api/state')).body.berths.find(b => b.id === 'B1');
    assert.equal(berthB1.ship_id, 'MV Kaveri');
  });

  await t.test('Scenario 8: Persistence across database reconnect', async () => {
    await request(app).post('/api/ships').send({ name: 'MV Persistent', priority: 'Low', container_count: 2 });

    // Close SQLite and reconnect
    closeDatabase();
    const reopenedDb = getDatabase();
    const row = reopenedDb.prepare('SELECT * FROM ships WHERE name = ?').get('MV Persistent');
    assert.ok(row);
    assert.equal(row.name, 'MV Persistent');
  });

  await t.test('Scenario 9: Live sync push stream connection', async () => {
    const res = await request(app)
      .get('/api/events')
      .set('Accept', 'text/event-stream')
      .buffer(false)
      .parse((res, callback) => {
        res.on('data', chunk => {
          const str = chunk.toString();
          if (str.includes('CONNECTED')) {
            res.destroy();
            callback(null, str);
          }
        });
      });
    assert.equal(res.status, 200);
  });

  await t.test('Scenario 10: Search container by ID, BL, BK, and ship name', async () => {
    const conts = (await request(app).get('/api/containers')).body;
    const sample = conts[0];

    // By Container ID
    const byId = await request(app).get(`/api/containers/search?q=${sample.id}`);
    assert.ok(byId.body.some(c => c.id === sample.id));

    // By Bill of Lading
    const byBl = await request(app).get(`/api/containers/search?q=${sample.bill_of_lading}`);
    assert.ok(byBl.body.some(c => c.id === sample.id));

    // By Booking No
    const byBk = await request(app).get(`/api/containers/search?q=${sample.booking_no}`);
    assert.ok(byBk.body.some(c => c.id === sample.id));

    // By Ship Name
    const byShip = await request(app).get(`/api/containers/search?q=${encodeURIComponent(sample.ship_id)}`);
    assert.ok(byShip.body.some(c => c.id === sample.id));
  });

  await t.test('Scenario What-If: POST /api/twin/scenario', async () => {
    const res = await request(app).post('/api/twin/scenario').send({ cranesDown: 2, extraShips: 3 });
    assert.equal(res.status, 200);
    assert.ok(res.body.turnaroundWithoutPortSync > res.body.turnaroundWithPortSync);
    assert.ok(res.body.advice);
  });
});
