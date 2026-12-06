import { getDatabase } from './database.js';

export function migrate(db = getDatabase()) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS ships (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      priority TEXT NOT NULL CHECK(priority IN ('High', 'Medium', 'Low')),
      cargo_type TEXT NOT NULL,
      eta_min INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('Approaching', 'Waiting approval', 'Docked', 'Departed')),
      berth_id TEXT NULL,
      arrived_at TEXT NULL,
      docked_at TEXT NULL,
      departed_at TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS containers (
      id TEXT PRIMARY KEY,
      bill_of_lading TEXT NOT NULL,
      booking_no TEXT NOT NULL,
      ship_id TEXT NULL,
      stage INTEGER NOT NULL CHECK(stage BETWEEN 0 AND 4),
      priority TEXT NOT NULL,
      location TEXT NOT NULL,
      cargo_type TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ship_id) REFERENCES ships(name) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS berths (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL CHECK(status IN ('Occupied', 'Vacant', 'Maintenance')),
      ship_id TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS cranes (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL CHECK(status IN ('Active', 'Idle', 'Maintenance')),
      health INTEGER NOT NULL,
      distance_m REAL NOT NULL,
      utilization INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      fuel_pct REAL NOT NULL,
      health_pct REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Idle', 'Moving', 'Loading', 'Maintenance')),
      distance_km REAL NOT NULL,
      fuel_used_l REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      duty TEXT NOT NULL CHECK(duty IN ('Available', 'On trip', 'Off duty')),
      hours_today REAL NOT NULL,
      trips INTEGER NOT NULL DEFAULT 0,
      skill REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      utilization_pct REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ship_id TEXT NOT NULL,
      berth_id TEXT NOT NULL,
      crane_id TEXT NOT NULL,
      vehicle_id TEXT NOT NULL,
      driver_id INTEGER NOT NULL,
      warehouse_id INTEGER NULL,
      dispatch_id TEXT NULL,
      created_at TEXT NOT NULL,
      released_at TEXT NULL,
      FOREIGN KEY (ship_id) REFERENCES ships(name) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dispatches (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL CHECK(mode IN ('Rail', 'Road')),
      destination TEXT NOT NULL,
      departs_at TEXT NOT NULL,
      container_count INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Planned', 'Scheduled', 'Loading', 'En Route', 'Departed', 'Delayed', 'Delivered'))
    );

    CREATE TABLE IF NOT EXISTS maintenance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id TEXT NOT NULL,
      task TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL CHECK(level IN ('ok', 'wa', 'bd')),
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      dismissed INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS kpi_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recorded_at TEXT NOT NULL,
      turnaround_min REAL NOT NULL,
      health_score REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Indexes on every foreign key and status column
    CREATE INDEX IF NOT EXISTS idx_containers_ship ON containers(ship_id);
    CREATE INDEX IF NOT EXISTS idx_containers_stage ON containers(stage);
    CREATE INDEX IF NOT EXISTS idx_ships_status ON ships(status);
    CREATE INDEX IF NOT EXISTS idx_berths_status ON berths(status);
    CREATE INDEX IF NOT EXISTS idx_cranes_status ON cranes(status);
    CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);
    CREATE INDEX IF NOT EXISTS idx_drivers_duty ON drivers(duty);
    CREATE INDEX IF NOT EXISTS idx_dispatches_status ON dispatches(status);
    CREATE INDEX IF NOT EXISTS idx_allocations_ship ON allocations(ship_id);
    CREATE INDEX IF NOT EXISTS idx_maintenance_done ON maintenance(done);
    CREATE INDEX IF NOT EXISTS idx_alerts_dismissed ON alerts(dismissed);

    -- =========================================================================
    -- RBAC & MULTI-ROLE SYSTEM TABLES
    -- =========================================================================

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT NOT NULL,
      terminal TEXT NOT NULL DEFAULT 'Nhava Sheva Terminal · JNPT',
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive', 'Suspended')),
      avatar_color TEXT NOT NULL DEFAULT '#2685FF',
      created_at TEXT NOT NULL,
      last_login TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      department TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id TEXT NOT NULL,
      permission_id TEXT NOT NULL,
      PRIMARY KEY (role_id, permission_id),
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
      FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NULL,
      username TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      resource TEXT NOT NULL,
      details TEXT NULL,
      ip_address TEXT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_trips (
      id TEXT PRIMARY KEY,
      driver_id INTEGER NOT NULL,
      driver_name TEXT NOT NULL,
      vehicle_id TEXT NOT NULL,
      container_id TEXT NOT NULL,
      pickup_location TEXT NOT NULL,
      dropoff_location TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Assigned', 'Accepted', 'Pickup Started', 'Container Loaded', 'In Transit', 'Arrived', 'Delivered')),
      assigned_at TEXT NOT NULL,
      started_at TEXT NULL,
      completed_at TEXT NULL,
      proof_note TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS crane_tasks (
      id TEXT PRIMARY KEY,
      crane_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      ship_name TEXT NOT NULL,
      berth_id TEXT NOT NULL,
      task_type TEXT NOT NULL CHECK(task_type IN ('Discharge', 'Loading', 'Maintenance Inspection')),
      containers_target INTEGER NOT NULL DEFAULT 6,
      containers_completed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'In Progress', 'Paused', 'Completed', 'Breakdown')),
      notes TEXT NULL,
      started_at TEXT NULL,
      completed_at TEXT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(username);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_driver_trips_driver ON driver_trips(driver_name);
    CREATE INDEX IF NOT EXISTS idx_driver_trips_status ON driver_trips(status);
    CREATE INDEX IF NOT EXISTS idx_crane_tasks_crane ON crane_tasks(crane_id);
    CREATE INDEX IF NOT EXISTS idx_crane_tasks_status ON crane_tasks(status);
  `);

  // Additive v2 migrations (safe & idempotent)
  const hasCol = (table, col) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    return cols.some(c => c.name === col);
  };

  if (!hasCol('containers', 'warehouse_id')) {
    db.exec('ALTER TABLE containers ADD COLUMN warehouse_id INTEGER NULL');
  }
  if (!hasCol('containers', 'dispatch_id')) {
    db.exec('ALTER TABLE containers ADD COLUMN dispatch_id TEXT NULL');
  }
  if (!hasCol('warehouses', 'capacity_units')) {
    db.exec('ALTER TABLE warehouses ADD COLUMN capacity_units INTEGER NOT NULL DEFAULT 50');
  }
  if (!hasCol('warehouses', 'base_load_units')) {
    db.exec('ALTER TABLE warehouses ADD COLUMN base_load_units INTEGER NOT NULL DEFAULT 0');
  }
  if (!hasCol('allocations', 'overrun_alerted')) {
    db.exec('ALTER TABLE allocations ADD COLUMN overrun_alerted INTEGER NOT NULL DEFAULT 0');
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_containers_warehouse ON containers(warehouse_id);
    CREATE INDEX IF NOT EXISTS idx_containers_dispatch ON containers(dispatch_id);
  `);

  // Ensure containers.ship_id is nullable for unbooked export containers
  const contCols = db.prepare('PRAGMA table_info(containers)').all();
  const shipIdCol = contCols.find(c => c.name === 'ship_id');
  if (shipIdCol && shipIdCol.notnull === 1) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE containers_new (
        id TEXT PRIMARY KEY,
        bill_of_lading TEXT NOT NULL,
        booking_no TEXT NOT NULL,
        ship_id TEXT NULL,
        stage INTEGER NOT NULL CHECK(stage BETWEEN 0 AND 4),
        priority TEXT NOT NULL,
        location TEXT NOT NULL,
        cargo_type TEXT NOT NULL,
        created_at TEXT NOT NULL,
        warehouse_id INTEGER NULL,
        dispatch_id TEXT NULL,
        FOREIGN KEY (ship_id) REFERENCES ships(name) ON DELETE CASCADE
      );
      INSERT INTO containers_new (id, bill_of_lading, booking_no, ship_id, stage, priority, location, cargo_type, created_at, warehouse_id, dispatch_id)
      SELECT id, bill_of_lading, booking_no, ship_id, stage, priority, location, cargo_type, created_at, warehouse_id, dispatch_id FROM containers;
      DROP TABLE containers;
      ALTER TABLE containers_new RENAME TO containers;
      CREATE INDEX IF NOT EXISTS idx_containers_ship ON containers(ship_id);
      CREATE INDEX IF NOT EXISTS idx_containers_stage ON containers(stage);
      CREATE INDEX IF NOT EXISTS idx_containers_warehouse ON containers(warehouse_id);
      CREATE INDEX IF NOT EXISTS idx_containers_dispatch ON containers(dispatch_id);
      PRAGMA foreign_keys = ON;
    `);
  }

  // Additive Export (loading) flow columns
  if (!hasCol('containers', 'direction')) {
    db.exec("ALTER TABLE containers ADD COLUMN direction TEXT NOT NULL DEFAULT 'import'");
  }
  if (!hasCol('containers', 'origin')) {
    db.exec('ALTER TABLE containers ADD COLUMN origin TEXT NULL');
  }
  if (!hasCol('containers', 'destination_port')) {
    db.exec('ALTER TABLE containers ADD COLUMN destination_port TEXT NULL');
  }
  if (!hasCol('containers', 'booked_vessel_id')) {
    db.exec('ALTER TABLE containers ADD COLUMN booked_vessel_id TEXT NULL');
  }
  if (!hasCol('containers', 'export_stage')) {
    db.exec('ALTER TABLE containers ADD COLUMN export_stage TEXT NULL');
  }
  if (!hasCol('containers', 'assigned_driver_id')) {
    db.exec('ALTER TABLE containers ADD COLUMN assigned_driver_id INTEGER NULL');
  }
  if (!hasCol('containers', 'assigned_driver_name')) {
    db.exec('ALTER TABLE containers ADD COLUMN assigned_driver_name TEXT NULL');
  }
  if (!hasCol('containers', 'claimed_at')) {
    db.exec('ALTER TABLE containers ADD COLUMN claimed_at TEXT NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_containers_assigned_driver ON containers(assigned_driver_name)');
  if (!hasCol('ships', 'export_phase')) {
    db.exec("ALTER TABLE ships ADD COLUMN export_phase TEXT NOT NULL DEFAULT 'none'");
  }
  if (!hasCol('ships', 'capacity_teu')) {
    db.exec('ALTER TABLE ships ADD COLUMN capacity_teu INTEGER NOT NULL DEFAULT 24');
  }

  // Ensure dispatches CHECK constraint supports full lifecycle ('Planned', 'En Route', 'Delivered')
  const dispTbl = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='dispatches'").get();
  if (dispTbl && dispTbl.sql && !dispTbl.sql.includes('Delivered')) {
    db.exec(`
      CREATE TABLE dispatches_new (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL CHECK(mode IN ('Rail', 'Road')),
        destination TEXT NOT NULL,
        departs_at TEXT NOT NULL,
        container_count INTEGER NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('Planned', 'Scheduled', 'Loading', 'En Route', 'Departed', 'Delayed', 'Delivered'))
      );
      INSERT INTO dispatches_new SELECT id, mode, destination, departs_at, container_count, status FROM dispatches;
      DROP TABLE dispatches;
      ALTER TABLE dispatches_new RENAME TO dispatches;
    `);
  }
}

export function rollbackV2(db = getDatabase()) {
  db.exec(`
    DROP INDEX IF EXISTS idx_containers_warehouse;
    DROP INDEX IF EXISTS idx_containers_dispatch;
  `);
  const hasCol = (table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col);
  if (hasCol('containers', 'warehouse_id')) db.exec('ALTER TABLE containers DROP COLUMN warehouse_id');
  if (hasCol('containers', 'dispatch_id')) db.exec('ALTER TABLE containers DROP COLUMN dispatch_id');
  if (hasCol('warehouses', 'capacity_units')) db.exec('ALTER TABLE warehouses DROP COLUMN capacity_units');
  if (hasCol('warehouses', 'base_load_units')) db.exec('ALTER TABLE warehouses DROP COLUMN base_load_units');
  if (hasCol('allocations', 'overrun_alerted')) db.exec('ALTER TABLE allocations DROP COLUMN overrun_alerted');
}

// Allow direct CLI run: npm run db:migrate
if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  try {
    const db = getDatabase();
    migrate(db);
    console.log('Database migration completed successfully.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
}
