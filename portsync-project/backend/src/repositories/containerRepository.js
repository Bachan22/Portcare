import { getDatabase } from '../db/database.js';

export const containerRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM containers ORDER BY ROWID ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM containers WHERE id = ?').get(id);
  },

  findByShip(shipName, db = getDatabase()) {
    return db.prepare('SELECT * FROM containers WHERE ship_id = ?').all(shipName);
  },

  createMany(containers, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO containers (id, bill_of_lading, booking_no, ship_id, stage, priority, location, cargo_type, created_at)
      VALUES (@id, @bill_of_lading, @booking_no, @ship_id, @stage, @priority, @location, @cargo_type, @created_at)
    `);
    for (const c of containers) {
      stmt.run(c);
    }
  },

  create(container, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO containers (id, bill_of_lading, booking_no, ship_id, stage, priority, location, cargo_type, created_at, warehouse_id, direction, origin, destination_port, booked_vessel_id, export_stage, assigned_driver_id, assigned_driver_name, claimed_at)
      VALUES (@id, @bill_of_lading, @booking_no, @ship_id, @stage, @priority, @location, @cargo_type, @created_at, @warehouse_id, @direction, @origin, @destination_port, @booked_vessel_id, @export_stage, @assigned_driver_id, @assigned_driver_name, @claimed_at)
    `);
    stmt.run({
      warehouse_id: null,
      direction: 'import',
      origin: null,
      destination_port: null,
      booked_vessel_id: null,
      export_stage: null,
      assigned_driver_id: null,
      assigned_driver_name: null,
      claimed_at: null,
      ...container
    });
    return this.findById(container.id, db);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE containers SET ${setClause} WHERE id = @id`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  },

  updateByShip(shipName, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return;
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE containers SET ${setClause} WHERE ship_id = @shipName`);
    stmt.run({ ...fields, shipName });
  },

  search(query, db = getDatabase()) {
    const q = `%${(query || '').trim()}%`;
    return db.prepare(`
      SELECT * FROM containers 
      WHERE id LIKE ? OR bill_of_lading LIKE ? OR booking_no LIKE ? OR ship_id LIKE ?
      ORDER BY ROWID ASC
    `).all(q, q, q, q);
  },

  deleteByShip(shipName, db = getDatabase()) {
    return db.prepare('DELETE FROM containers WHERE ship_id = ?').run(shipName);
  }
};
