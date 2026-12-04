import { getDatabase } from '../db/database.js';

export const shipRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM ships ORDER BY ROWID ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM ships WHERE id = ? OR name = ? COLLATE NOCASE').get(id, id);
  },

  findByName(name, db = getDatabase()) {
    return db.prepare('SELECT * FROM ships WHERE name = ? COLLATE NOCASE').get(name);
  },

  create(ship, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO ships (id, name, priority, cargo_type, eta_min, status, berth_id, arrived_at, docked_at, departed_at)
      VALUES (@id, @name, @priority, @cargo_type, @eta_min, @status, @berth_id, @arrived_at, @docked_at, @departed_at)
    `);
    stmt.run(ship);
    return this.findById(ship.id, db);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE ships SET ${setClause} WHERE id = @id OR name = @id COLLATE NOCASE`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  },

  delete(id, db = getDatabase()) {
    const stmt = db.prepare('DELETE FROM ships WHERE id = ? OR name = ? COLLATE NOCASE');
    return stmt.run(id, id);
  }
};
