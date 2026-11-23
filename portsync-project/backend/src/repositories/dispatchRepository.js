import { getDatabase } from '../db/database.js';

export const dispatchRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM dispatches ORDER BY ROWID ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM dispatches WHERE id = ?').get(id);
  },

  create(dispatch, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO dispatches (id, mode, destination, departs_at, container_count, status)
      VALUES (@id, @mode, @destination, @departs_at, @container_count, @status)
    `);
    stmt.run(dispatch);
    return this.findById(dispatch.id, db);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE dispatches SET ${setClause} WHERE id = @id`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  }
};
