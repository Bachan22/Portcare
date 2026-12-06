import { getDatabase } from './database.js';
import { migrate } from './migrate.js';
import { authService } from '../services/authService.js';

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
    db.prepare('DELETE FROM driver_trips').run();
    db.prepare('DELETE FROM crane_tasks').run();
    db.prepare('DELETE FROM audit_logs').run();
    db.prepare('DELETE FROM role_permissions').run();
    db.prepare('DELETE FROM permissions').run();
    db.prepare('DELETE FROM roles').run();
    db.prepare('DELETE FROM users').run();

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
      ...generateContainers('MV Kaveri', 2, 'General', 'High', 2, 'Quay B1'),
      ...generateContainers('MV Kaveri', 3, 'General', 'High', 1, 'Berth B1'),
      ...generateContainers('MV Narmada', 2, 'Reefer', 'Medium', 3, 'Gate 2'),
      ...generateContainers('MV Narmada', 2, 'Reefer', 'Medium', 1, 'Berth B2'),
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
      { key: 'berth_window_max', value: '7' },
      { key: 'ship_recycle_delay_sec', value: '60' }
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

    // 14. RBAC Roles
    const rolesData = [
      { id: 'admin', name: 'Central Administrator', department: 'Executive', description: 'Complete centralized oversight and control over all port operations, users, and safety.' },
      { id: 'super_admin', name: 'Super Admin', department: 'System', description: 'Technical system administration, global configs, security audits, and infrastructure.' },
      { id: 'port_manager', name: 'Port Manager', department: 'Terminal Management', description: 'Port-wide operational efficiency, berth coordination, and high-level approvals.' },
      { id: 'ship_ops', name: 'Ship Operations Officer', department: 'Harbour Control', description: 'Incoming vessel registration, radar tracking, and berthing requests.' },
      { id: 'berth_manager', name: 'Berth Manager', department: 'Quayside Operations', description: 'Berth allocation, draft clearance checks, and strict 5-7 min turnaround timers.' },
      { id: 'crane_operator', name: 'Crane Operator', department: 'Quayside Equipment', description: 'Dedicated quay crane hoist operation, container discharge, and breakdown logging.' },
      { id: 'truck_driver', name: 'Truck Driver', department: 'Internal Haulage', description: 'Mobile-first driver console for haulage tasks from quayside to yard blocks.' },
      { id: 'fleet_manager', name: 'Fleet Manager', department: 'Logistics & Fleet', description: 'Truck health, diesel refueling, maintenance scheduling, and vehicle assignment.' },
      { id: 'warehouse_manager', name: 'Warehouse Manager', department: 'Storage & Warehousing', description: 'Yard block management, reefer cold storage capacity, and container retrieval.' },
      { id: 'dispatch_manager', name: 'Dispatch Manager', department: 'Intermodal Dispatch', description: 'Inland container depot trains (Delhi/Ahmedabad) and highway road convoys.' },
      { id: 'maintenance_engineer', name: 'Maintenance Engineer', department: 'Engineering & Maintenance', description: 'Equipment inspection, breakdown repairs, and preventative servicing.' },
      { id: 'ai_analyst', name: 'AI Operations Analyst', department: 'Analytics & Strategy', description: 'Explainable AI scoring, turnaround benchmarks, and what-if simulation scenarios.' }
    ];
    const insertRole = db.prepare('INSERT INTO roles (id, name, department, description) VALUES (@id, @name, @department, @description)');
    for (const r of rolesData) insertRole.run(r);

    // 15. RBAC Permissions
    const permissionsData = [
      { id: 'ships:view', category: 'Ships', name: 'View Ships', description: 'View incoming and docked vessels' },
      { id: 'ships:create', category: 'Ships', name: 'Register Ships', description: 'Register new vessel manifests' },
      { id: 'ships:update', category: 'Ships', name: 'Update Ships', description: 'Update vessel status and ETA' },
      { id: 'ships:depart', category: 'Ships', name: 'Depart Ships', description: 'Clear vessel for sea departure' },
      { id: 'berths:view', category: 'Berths', name: 'View Berths', description: 'View berth occupancy and timers' },
      { id: 'berths:update', category: 'Berths', name: 'Toggle Berths', description: 'Set berth to Vacant or Maintenance' },
      { id: 'berths:allocate', category: 'Berths', name: 'Approve Allocation', description: 'Approve multi-factor resource plan' },
      { id: 'cranes:view', category: 'Cranes', name: 'View Cranes', description: 'View quay crane status and telemetry' },
      { id: 'cranes:operate', category: 'Cranes', name: 'Operate Crane', description: 'Log hoist operations and container handling' },
      { id: 'fleet:view', category: 'Fleet', name: 'View Vehicles', description: 'View truck telemetry and fuel levels' },
      { id: 'fleet:assign', category: 'Fleet', name: 'Assign Vehicles', description: 'Assign trucks to haulage duties' },
      { id: 'fleet:refuel', category: 'Fleet', name: 'Refuel Vehicles', description: 'Authorize fuel replenishment' },
      { id: 'drivers:view', category: 'Drivers', name: 'View Drivers', description: 'View driver shift and duty status' },
      { id: 'drivers:manage', category: 'Drivers', name: 'Manage Drivers', description: 'Update driver duty and rest cycle' },
      { id: 'drivers:trip_update', category: 'Drivers', name: 'Update Trips', description: 'Acknowledge, transit and deliver cargo' },
      { id: 'containers:claim', category: 'Drivers', name: 'Claim Containers', description: 'Claim and load eligible transfer manifest containers' },
      { id: 'yard:view', category: 'Yard', name: 'View Yard', description: 'View yard containers and warehouse utilization' },
      { id: 'yard:move', category: 'Yard', name: 'Move Containers', description: 'Advance containers across lifecycle stages' },
      { id: 'yard:manage', category: 'Yard', name: 'Manage Yard', description: 'Zoning and hazardous/reefer storage allocation' },
      { id: 'dispatch:view', category: 'Dispatch', name: 'View Dispatch', description: 'View scheduled outbound trains and trucks' },
      { id: 'dispatch:create', category: 'Dispatch', name: 'Schedule Dispatch', description: 'Plan outbound intermodal departures' },
      { id: 'dispatch:depart', category: 'Dispatch', name: 'Authorize Gate Out', description: 'Mark outbound convoys departed' },
      { id: 'maintenance:view', category: 'Maintenance', name: 'View Maintenance', description: 'View open repair and service orders' },
      { id: 'maintenance:create', category: 'Maintenance', name: 'Log Breakdown', description: 'Report equipment fault' },
      { id: 'maintenance:resolve', category: 'Maintenance', name: 'Signoff Repair', description: 'Restore equipment to operational service' },
      { id: 'analytics:view', category: 'Analytics', name: 'View Insights', description: 'Access KPI analytics and trend charts' },
      { id: 'analytics:simulate', category: 'Analytics', name: 'Run Simulations', description: 'Execute what-if port stress scenarios' },
      { id: 'users:manage', category: 'Security', name: 'Manage Users', description: 'Create, update and delete staff accounts' },
      { id: 'roles:manage', category: 'Security', name: 'Manage Roles', description: 'Configure RBAC permission policies' },
      { id: 'audit:view', category: 'Security', name: 'View Audit Logs', description: 'Access enterprise security audit trails' }
    ];
    const insertPerm = db.prepare('INSERT INTO permissions (id, category, name, description) VALUES (@id, @category, @name, @description)');
    for (const p of permissionsData) insertPerm.run(p);

    // 16. Role Permissions Mappings
    const rolePermMap = {
      port_manager: ['ships:view', 'ships:update', 'berths:view', 'berths:allocate', 'cranes:view', 'fleet:view', 'yard:view', 'dispatch:view', 'analytics:view', 'audit:view'],
      ship_ops: ['ships:view', 'ships:create', 'ships:update', 'berths:view', 'berths:allocate'],
      berth_manager: ['berths:view', 'berths:update', 'berths:allocate', 'ships:view', 'cranes:view'],
      crane_operator: ['cranes:view', 'cranes:operate', 'maintenance:create'],
      truck_driver: ['drivers:trip_update', 'containers:claim', 'fleet:view'],
      fleet_manager: ['fleet:view', 'fleet:assign', 'fleet:refuel', 'drivers:view', 'drivers:manage', 'maintenance:create'],
      warehouse_manager: ['yard:view', 'yard:move', 'yard:manage', 'dispatch:view'],
      dispatch_manager: ['dispatch:view', 'dispatch:create', 'dispatch:depart', 'fleet:view', 'drivers:view'],
      maintenance_engineer: ['maintenance:view', 'maintenance:create', 'maintenance:resolve', 'cranes:view', 'fleet:view'],
      ai_analyst: ['analytics:view', 'analytics:simulate', 'ships:view', 'berths:view', 'yard:view']
    };
    const insertRolePerm = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const [rId, pList] of Object.entries(rolePermMap)) {
      for (const pId of pList) {
        insertRolePerm.run(rId, pId);
      }
    }

    // 17. Seed Users with Password Hash (Default Password: password123)
    const demoPasswordHash = authService.hashPassword('password123');
    const usersData = [
      { id: 'USR-001', username: 'admin', email: 'admin@portsync.io', full_name: 'Chief Port Administrator', role: 'admin', department: 'Executive Management', avatar_color: '#183B50' },
      { id: 'USR-002', username: 'superadmin', email: 'superadmin@portsync.io', full_name: 'Super Technical Administrator', role: 'super_admin', department: 'IT & Infrastructure', avatar_color: '#263238' },
      { id: 'USR-003', username: 'portmanager', email: 'vikram@portsync.io', full_name: 'Vikram Sethi', role: 'port_manager', department: 'Terminal Management', avatar_color: '#287A83' },
      { id: 'USR-004', username: 'shipops', email: 'arun@portsync.io', full_name: 'Capt. Arun Mehta', role: 'ship_ops', department: 'Harbour Control', avatar_color: '#183B50' },
      { id: 'USR-005', username: 'berthmaster', email: 'priya@portsync.io', full_name: 'Priya Sharma', role: 'berth_manager', department: 'Quayside Operations', avatar_color: '#287A83' },
      { id: 'USR-006', username: 'craneop', email: 'rajesh@portsync.io', full_name: 'Rajesh Kumar', role: 'crane_operator', department: 'Quayside Equipment', avatar_color: '#D69B42' },
      { id: 'USR-007', username: 'driver.ravi', email: 'ravi@portsync.io', full_name: 'Ravi Patil', role: 'truck_driver', department: 'Internal Haulage', avatar_color: '#263238' },
      { id: 'USR-008', username: 'fleetmgr', email: 'suresh@portsync.io', full_name: 'Suresh Verma', role: 'fleet_manager', department: 'Logistics & Fleet', avatar_color: '#183B50' },
      { id: 'USR-009', username: 'warehousesup', email: 'kavita@portsync.io', full_name: 'Kavita Deshmukh', role: 'warehouse_manager', department: 'Storage & Warehousing', avatar_color: '#287A83' },
      { id: 'USR-010', username: 'dispatchmgr', email: 'rohit@portsync.io', full_name: 'Rohit Malhotra', role: 'dispatch_manager', department: 'Intermodal Dispatch', avatar_color: '#D69B42' },
      { id: 'USR-011', username: 'mainteng', email: 'anand@portsync.io', full_name: 'Anand Kulkarni', role: 'maintenance_engineer', department: 'Engineering & Maintenance', avatar_color: '#667085' },
      { id: 'USR-012', username: 'aianalyst', email: 'sneha@portsync.io', full_name: 'Dr. Sneha Roy', role: 'ai_analyst', department: 'Analytics & Strategy', avatar_color: '#287A83' },
      { id: 'USR-013', username: 'driver.sunil', email: 'sunil@portsync.io', full_name: 'Sunil Yadav', role: 'truck_driver', department: 'Internal Haulage', avatar_color: '#183B50' }
    ];

    const insertUser = db.prepare(`
      INSERT INTO users (id, username, email, password_hash, full_name, role, department, terminal, status, avatar_color, created_at)
      VALUES (@id, @username, @email, @password_hash, @full_name, @role, @department, 'Nhava Sheva Terminal · JNPT', 'Active', @avatar_color, @created_at)
    `);
    for (const u of usersData) {
      insertUser.run({ ...u, password_hash: demoPasswordHash, created_at: now.toISOString() });
    }

    // 18. Initial Driver Delivery Trips (for Ravi Patil, Sunil Yadav)
    const insertTrip = db.prepare(`
      INSERT INTO driver_trips (id, driver_id, driver_name, vehicle_id, container_id, pickup_location, dropoff_location, status, assigned_at)
      VALUES (@id, @driver_id, @driver_name, @vehicle_id, @container_id, @pickup_location, @dropoff_location, @status, @assigned_at)
    `);

    insertTrip.run({
      id: 'TRP-101',
      driver_id: 1,
      driver_name: 'Ravi Patil',
      vehicle_id: 'TRK-101',
      container_id: 'MVKU1001',
      pickup_location: 'Berth B1 (Quayside)',
      dropoff_location: 'Warehouse W1 (General Block)',
      status: 'In Transit',
      assigned_at: new Date(now.getTime() - 15 * 60000).toISOString()
    });

    insertTrip.run({
      id: 'TRP-102',
      driver_id: 1,
      driver_name: 'Ravi Patil',
      vehicle_id: 'TRK-101',
      container_id: 'MVKU1002',
      pickup_location: 'Berth B1 (Quayside)',
      dropoff_location: 'Yard block A',
      status: 'Assigned',
      assigned_at: new Date(now.getTime() - 5 * 60000).toISOString()
    });

    insertTrip.run({
      id: 'TRP-103',
      driver_id: 3,
      driver_name: 'Sunil Yadav',
      vehicle_id: 'TRK-102',
      container_id: 'MVNU2001',
      pickup_location: 'Berth B2 (Quayside)',
      dropoff_location: 'Cold store W3 (Reefer)',
      status: 'Accepted',
      assigned_at: new Date(now.getTime() - 10 * 60000).toISOString()
    });

    // 19. Initial Crane Tasks (for Rajesh Kumar, QC-01, QC-02)
    const insertCraneTask = db.prepare(`
      INSERT INTO crane_tasks (id, crane_id, operator_name, ship_name, berth_id, task_type, containers_target, containers_completed, status, started_at)
      VALUES (@id, @crane_id, @operator_name, @ship_name, @berth_id, @task_type, @containers_target, @containers_completed, @status, @started_at)
    `);

    insertCraneTask.run({
      id: 'TSK-CR-001',
      crane_id: 'QC-01',
      operator_name: 'Rajesh Kumar',
      ship_name: 'MV Kaveri',
      berth_id: 'B1',
      task_type: 'Discharge',
      containers_target: 8,
      containers_completed: 6,
      status: 'In Progress',
      started_at: new Date(now.getTime() - 25 * 60000).toISOString()
    });

    insertCraneTask.run({
      id: 'TSK-CR-002',
      crane_id: 'QC-02',
      operator_name: 'Vikram Jadhav',
      ship_name: 'MV Narmada',
      berth_id: 'B2',
      task_type: 'Discharge',
      containers_target: 6,
      containers_completed: 4,
      status: 'In Progress',
      started_at: new Date(now.getTime() - 20 * 60000).toISOString()
    });

    // 20. Initial Audit Logs
    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (username, role, action, resource, details, ip_address, created_at)
      VALUES (@username, @role, @action, @resource, @details, @ip_address, @created_at)
    `);
    insertAudit.run({
      username: 'system',
      role: 'super_admin',
      action: 'SYSTEM_INIT',
      resource: 'RBAC',
      details: 'PortSync Multi-Role RBAC system initialized with 12 departments',
      ip_address: '127.0.0.1',
      created_at: now.toISOString()
    });
    insertAudit.run({
      username: 'admin',
      role: 'admin',
      action: 'ALLOCATION_APPROVED',
      resource: 'BERTH:B1',
      details: 'Approved allocation plan for MV Kaveri at Berth B1',
      ip_address: '127.0.0.1',
      created_at: new Date(now.getTime() - 30 * 60000).toISOString()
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
