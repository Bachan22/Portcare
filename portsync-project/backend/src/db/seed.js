import { getDatabase } from './database.js';
import { migrate } from './migrate.js';

let containerCounter = Math.floor(Date.now() % 100000);

export function generateContainers(shipName, count, cargoType, priority, stage = 0, location = 'On ship') {
  const prefix = (shipName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CNT') + 'U';
  const containers = [];
  const now = new Date().toISOString();
  const baseNum = (Date.now() % 800000);
  for (let i = 0; i < count; i++) {
    containerCounter++;
    const uniqueNum = baseNum + (containerCounter * 37) + i;
    containers.push({
      id: `${prefix}${1000000 + (uniqueNum % 8900000)}`,
      bill_of_lading: `BL-${88000 + (uniqueNum % 900000)}`,
      booking_no: `BK-${5400 + (uniqueNum % 900000)}`,
      ship_id: shipName,
      stage: stage,
      priority: priority,
      location: location,
      cargo_type: cargoType,
      created_at: now
    });
  }
  return containers;
}

export function seed(db = getDatabase()) {
  migrate(db);

  const resetAll = db.transaction(() => {
    // Clear all existing data
    db.prepare('DELETE FROM alerts').run();
    db.prepare('DELETE FROM maintenance').run();
    db.prepare('DELETE FROM allocations').run();
    db.prepare('DELETE FROM dispatches').run();
    db.prepare('DELETE FROM containers').run();
    db.prepare('DELETE FROM ships').run();
    db.prepare('DELETE FROM berths').run();
    db.prepare('DELETE FROM cranes').run();
    db.prepare('DELETE FROM vehicles').run();
    db.prepare('DELETE FROM drivers').run();
    db.prepare('DELETE FROM warehouses').run();
    db.prepare('DELETE FROM kpi_history').run();
    db.prepare('DELETE FROM settings').run();

    containerCounter = 1;
    const now = new Date();

    // 1. Ships
    const insertShip = db.prepare(`
      INSERT INTO ships (id, name, priority, cargo_type, eta_min, status, berth_id, arrived_at, docked_at, departed_at)
      VALUES (@id, @name, @priority, @cargo_type, @eta_min, @status, @berth_id, @arrived_at, @docked_at, @departed_at)
    `);

    const shipsData = [
      { id: 'SHP-1', name: 'MV Kaveri', priority: 'High', cargo_type: 'General', eta_min: 0, status: 'Docked', berth_id: 'B1', arrived_at: new Date(now.getTime() - 10 * 60000).toISOString(), docked_at: new Date(now.getTime() - 4 * 60000).toISOString(), departed_at: null },
      { id: 'SHP-2', name: 'MV Narmada', priority: 'Medium', cargo_type: 'Reefer', eta_min: 0, status: 'Docked', berth_id: 'B2', arrived_at: new Date(now.getTime() - 12 * 60000).toISOString(), docked_at: new Date(now.getTime() - 5.5 * 60000).toISOString(), departed_at: null },
      { id: 'SHP-3', name: 'MV Godavari', priority: 'High', cargo_type: 'General', eta_min: 0, status: 'Waiting approval', berth_id: null, arrived_at: new Date(now.getTime() - 2 * 60000).toISOString(), docked_at: null, departed_at: null },
      { id: 'SHP-4', name: 'MV Tapti', priority: 'Low', cargo_type: 'General', eta_min: 11, status: 'Approaching', berth_id: null, arrived_at: null, docked_at: null, departed_at: null },
      { id: 'SHP-5', name: 'MV Sutlej', priority: 'Medium', cargo_type: 'Reefer', eta_min: 19, status: 'Approaching', berth_id: null, arrived_at: null, docked_at: null, departed_at: null }
    ];

    for (const s of shipsData) {
      insertShip.run(s);
    }

    // 2. Containers (reproducing exact seed counts and attributes)
    const insertContainer = db.prepare(`
      INSERT INTO containers (id, bill_of_lading, booking_no, ship_id, stage, priority, location, cargo_type, created_at)
      VALUES (@id, @bill_of_lading, @booking_no, @ship_id, @stage, @priority, @location, @cargo_type, @created_at)
    `);

    const contsData = [
      ...generateContainers('MV Kaveri', 5, 'General', 'High', 2, 'Quay B1'),
      ...generateContainers('MV Narmada', 4, 'Reefer', 'Medium', 3, 'Gate 2'),
      ...generateContainers('MV Godavari', 8, 'General', 'High', 0, 'On ship'),
      ...generateContainers('MV Tapti', 5, 'General', 'Low', 0, 'On ship'),
      ...generateContainers('MV Sutlej', 6, 'Reefer', 'Medium', 0, 'On ship')
    ];

    for (const c of contsData) {
      insertContainer.run(c);
    }

    // 3. Berths
    const insertBerth = db.prepare(`
      INSERT INTO berths (id, status, ship_id) VALUES (@id, @status, @ship_id)
    `);
    const berthsData = [
      { id: 'B1', status: 'Occupied', ship_id: 'MV Kaveri' },
      { id: 'B2', status: 'Occupied', ship_id: 'MV Narmada' },
      { id: 'B3', status: 'Maintenance', ship_id: null },
      { id: 'B4', status: 'Vacant', ship_id: null }
    ];
    for (const b of berthsData) {
      insertBerth.run(b);
    }

    // 4. Cranes
    const insertCrane = db.prepare(`
      INSERT INTO cranes (id, status, health, distance_m, utilization)
      VALUES (@id, @status, @health, @distance_m, @utilization)
    `);
    const cranesData = [
      { id: 'QC-01', status: 'Active', health: 92, distance_m: 12, utilization: 81 },
      { id: 'QC-02', status: 'Active', health: 88, distance_m: 14, utilization: 77 },
      { id: 'QC-03', status: 'Idle', health: 95, distance_m: 10, utilization: 84 },
      { id: 'QC-04', status: 'Idle', health: 97, distance_m: 18, utilization: 63 },
      { id: 'QC-05', status: 'Idle', health: 90, distance_m: 9, utilization: 58 },
      { id: 'QC-06', status: 'Maintenance', health: 61, distance_m: 30, utilization: 0 }
    ];
    for (const cr of cranesData) {
      insertCrane.run(cr);
    }

    // 5. Vehicles (8 vehicles, sum of fuel_used_l = 2140)
    const insertVehicle = db.prepare(`
      INSERT INTO vehicles (id, fuel_pct, health_pct, status, distance_km, fuel_used_l)
      VALUES (@id, @fuel_pct, @health_pct, @status, @distance_km, @fuel_used_l)
    `);
    const vehiclesData = [
      { id: 'TRK-101', fuel_pct: 82, health_pct: 94, status: 'Idle', distance_km: 1.2, fuel_used_l: 240 },
      { id: 'TRK-102', fuel_pct: 35, health_pct: 88, status: 'Moving', distance_km: 3.4, fuel_used_l: 310 },
      { id: 'TRK-103', fuel_pct: 64, health_pct: 91, status: 'Idle', distance_km: 2.1, fuel_used_l: 210 },
      { id: 'TRK-104', fuel_pct: 91, health_pct: 72, status: 'Idle', distance_km: 0.8, fuel_used_l: 180 },
      { id: 'TRK-105', fuel_pct: 48, health_pct: 96, status: 'Loading', distance_km: 1.9, fuel_used_l: 290 },
      { id: 'TRK-106', fuel_pct: 22, health_pct: 58, status: 'Maintenance', distance_km: 5.0, fuel_used_l: 380 },
      { id: 'TRK-107', fuel_pct: 77, health_pct: 93, status: 'Moving', distance_km: 2.8, fuel_used_l: 270 },
      { id: 'TRK-108', fuel_pct: 69, health_pct: 89, status: 'Idle', distance_km: 1.5, fuel_used_l: 260 }
    ];
    for (const v of vehiclesData) {
      insertVehicle.run(v);
    }

    // 6. Drivers
    const insertDriver = db.prepare(`
      INSERT INTO drivers (name, duty, hours_today, trips, skill)
      VALUES (@name, @duty, @hours_today, @trips, @skill)
    `);
    const driversData = [
      { name: 'Ravi Patil', duty: 'Available', hours_today: 3.5, trips: 9, skill: 0.9 },
      { name: 'Anita Shaikh', duty: 'On trip', hours_today: 5.0, trips: 12, skill: 0.95 },
      { name: 'Sunil Yadav', duty: 'Available', hours_today: 6.8, trips: 15, skill: 0.8 },
      { name: 'Meera Nair', duty: 'Available', hours_today: 2.1, trips: 5, skill: 0.85 },
      { name: 'Imran Khan', duty: 'Off duty', hours_today: 0.0, trips: 0, skill: 0.9 },
      { name: 'Deepak Rane', duty: 'On trip', hours_today: 4.2, trips: 10, skill: 0.75 }
    ];
    for (const d of driversData) {
      insertDriver.run(d);
    }

    // 7. Warehouses
    const insertWarehouse = db.prepare(`
      INSERT INTO warehouses (name, type, utilization_pct, capacity_units, base_load_units)
      VALUES (@name, @type, @utilization_pct, @capacity_units, @base_load_units)
    `);
    const warehousesData = [
      { name: 'Warehouse W1', type: 'General', utilization_pct: 78, capacity_units: 50, base_load_units: 34 },
      { name: 'Warehouse W2', type: 'General', utilization_pct: 91, capacity_units: 100, base_load_units: 87 },
      { name: 'Cold store W3', type: 'Reefer', utilization_pct: 54, capacity_units: 50, base_load_units: 27 },
      { name: 'Yard block A', type: 'Open yard', utilization_pct: 66, capacity_units: 50, base_load_units: 33 },
      { name: 'Rail yard', type: 'Rail load', utilization_pct: 62, capacity_units: 50, base_load_units: 31 }
    ];
    for (const w of warehousesData) {
      insertWarehouse.run(w);
    }

    // 8. Dispatches (container_count matches linked containers)
    const insertDispatch = db.prepare(`
      INSERT INTO dispatches (id, mode, destination, departs_at, container_count, status)
      VALUES (@id, @mode, @destination, @departs_at, @container_count, @status)
    `);
    const dispatchesData = [
      { id: 'DSP-301', mode: 'Rail', destination: 'Delhi ICD', departs_at: '14:20', container_count: 5, status: 'Loading' },
      { id: 'DSP-302', mode: 'Road', destination: 'Pune', departs_at: '14:35', container_count: 4, status: 'Scheduled' },
      { id: 'DSP-303', mode: 'Rail', destination: 'Ahmedabad', departs_at: '15:10', container_count: 0, status: 'Scheduled' }
    ];
    for (const disp of dispatchesData) {
      insertDispatch.run(disp);
    }

    // Link existing docked ships' containers to their warehouse & dispatch
    const w1Row = db.prepare('SELECT id FROM warehouses WHERE name = ?').get('Warehouse W1');
    const w2Row = db.prepare('SELECT id FROM warehouses WHERE name = ?').get('Warehouse W2');
    if (w1Row) {
      db.prepare('UPDATE containers SET warehouse_id = ?, dispatch_id = ? WHERE ship_id = ?')
        .run(w1Row.id, 'DSP-301', 'MV Kaveri');
    }
    if (w2Row) {
      db.prepare('UPDATE containers SET warehouse_id = ?, dispatch_id = ? WHERE ship_id = ?')
        .run(w2Row.id, 'DSP-302', 'MV Narmada');
    }

    // 9. Alerts
    const insertAlert = db.prepare(`
      INSERT INTO alerts (level, message, created_at, dismissed)
      VALUES (@level, @message, @created_at, @dismissed)
    `);
    const alertsData = [
      { level: 'bd', message: 'Warehouse W2 is at 91% capacity. Divert new containers to W1 or W3.', created_at: now.toISOString(), dismissed: 0 },
      { level: 'wa', message: 'Berth B3 is under maintenance.', created_at: now.toISOString(), dismissed: 0 },
      { level: 'wa', message: 'TRK-106 fuel is at 22% and health is low. Schedule service.', created_at: now.toISOString(), dismissed: 0 }
    ];
    for (const al of alertsData) {
      insertAlert.run(al);
    }

    // 10. Maintenance
    const insertMaint = db.prepare(`
      INSERT INTO maintenance (asset_id, task, scheduled_for, done)
      VALUES (@asset_id, @task, @scheduled_for, @done)
    `);
    const maintData = [
      { asset_id: 'QC-06', task: 'Boom inspection', scheduled_for: 'Today 15:00', done: 0 },
      { asset_id: 'TRK-106', task: 'Brake service', scheduled_for: 'Today 16:30', done: 0 }
    ];
    for (const m of maintData) {
      insertMaint.run(m);
    }

    // 11. KPI History (trend from data.js: [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1])
    const insertKpi = db.prepare(`
      INSERT INTO kpi_history (recorded_at, turnaround_min, health_score)
      VALUES (@recorded_at, @turnaround_min, @health_score)
    `);
    const trend = [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1];
    trend.forEach((turnaround, idx) => {
      const recordedAt = new Date(now.getTime() - (trend.length - idx) * 3600000).toISOString();
      insertKpi.run({
        recorded_at: recordedAt,
        turnaround_min: turnaround,
        health_score: 87
      });
    });

    // 12. Settings (baseline numbers for manual comparisons)
    const insertSetting = db.prepare(`
      INSERT INTO settings (key, value) VALUES (@key, @value)
    `);
    const settingsData = [
      { key: 'manual_turnaround_min', value: '11.5' },
      { key: 'manual_crane_idle_pct', value: '34' },
      { key: 'manual_yard_wait_h', value: '9.2' },
      { key: 'manual_fuel_cost_lakh', value: '1.84' },
      { key: 'manual_co2_tonnes', value: '12.6' },
      { key: 'berth_window_min', value: '5' },
      { key: 'berth_window_max', value: '7' }
    ];
    for (const st of settingsData) {
      insertSetting.run(st);
    }

    // 13. Allocations (for the two docked ships)
    const anita = db.prepare('SELECT id FROM drivers WHERE name = ?').get('Anita Shaikh');
    const deepak = db.prepare('SELECT id FROM drivers WHERE name = ?').get('Deepak Rane');
    const w1 = db.prepare('SELECT id FROM warehouses WHERE name = ?').get('Warehouse W1');
    const w2 = db.prepare('SELECT id FROM warehouses WHERE name = ?').get('Warehouse W2');

    const insertAlloc = db.prepare(`
      INSERT INTO allocations (ship_id, berth_id, crane_id, vehicle_id, driver_id, warehouse_id, dispatch_id, created_at)
      VALUES (@ship_id, @berth_id, @crane_id, @vehicle_id, @driver_id, @warehouse_id, @dispatch_id, @created_at)
    `);

    insertAlloc.run({
      ship_id: 'MV Kaveri',
      berth_id: 'B1',
      crane_id: 'QC-01',
      vehicle_id: 'TRK-105',
      driver_id: anita?.id || 2,
      warehouse_id: w1?.id || 1,
      dispatch_id: 'DSP-301',
      created_at: new Date(now.getTime() - 30 * 60000).toISOString()
    });

    insertAlloc.run({
      ship_id: 'MV Narmada',
      berth_id: 'B2',
      crane_id: 'QC-02',
      vehicle_id: 'TRK-107',
      driver_id: deepak?.id || 6,
      warehouse_id: w2?.id || 2,
      dispatch_id: 'DSP-302',
      created_at: new Date(now.getTime() - 25 * 60000).toISOString()
    });
  });

  resetAll();
}

// Allow direct CLI run: npm run db:seed
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  try {
    const db = getDatabase();
    seed(db);
    console.log('Database seeded successfully.');
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}
