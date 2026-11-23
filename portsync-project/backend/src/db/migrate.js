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
      ship_id TEXT NOT NULL,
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
      status TEXT NOT NULL CHECK(status IN ('Scheduled', 'Loading', 'Departed', 'Delayed'))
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
  `);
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
