import { getDatabase } from '../db/database.js';

export const berthRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM berths ORDER BY id ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM berths WHERE id = ?').get(id);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE berths SET ${setClause} WHERE id = @id`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  }
};
