import { getDatabase } from '../db/database.js';

export const craneRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM cranes ORDER BY id ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM cranes WHERE id = ?').get(id);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE cranes SET ${setClause} WHERE id = @id`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  }
};
