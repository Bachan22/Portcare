import { getDatabase } from '../db/database.js';

export const allocationRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM allocations ORDER BY id DESC').all();
  },

  findByShip(shipName, db = getDatabase()) {
    return db.prepare('SELECT * FROM allocations WHERE ship_id = ? AND released_at IS NULL ORDER BY id DESC LIMIT 1').get(shipName);
  },

  create(alloc, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO allocations (ship_id, berth_id, crane_id, vehicle_id, driver_id, warehouse_id, dispatch_id, created_at, released_at)
      VALUES (@ship_id, @berth_id, @crane_id, @vehicle_id, @driver_id, @warehouse_id, @dispatch_id, @created_at, @released_at)
    `);
    const info = stmt.run({
      ...alloc,
      created_at: alloc.created_at || new Date().toISOString(),
      released_at: null
    });
    return db.prepare('SELECT * FROM allocations WHERE id = ?').get(info.lastInsertRowid);
  },

  releaseByShip(shipName, db = getDatabase()) {
    const now = new Date().toISOString();
    return db.prepare('UPDATE allocations SET released_at = ? WHERE ship_id = ? AND released_at IS NULL').run(now, shipName);
  }
};
