import { getDatabase } from '../db/database.js';

export const warehouseRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM warehouses ORDER BY id ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM warehouses WHERE id = ? OR name = ?').get(id, id);
  },

  findByName(name, db = getDatabase()) {
    return db.prepare('SELECT * FROM warehouses WHERE name = ?').get(name);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE warehouses SET ${setClause} WHERE id = @id OR name = @id`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  }
};
