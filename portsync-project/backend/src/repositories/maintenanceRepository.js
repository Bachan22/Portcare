import { getDatabase } from '../db/database.js';

export const maintenanceRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM maintenance WHERE done = 0 ORDER BY id ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM maintenance WHERE id = ?').get(id);
  },

  create(maint, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO maintenance (asset_id, task, scheduled_for, done)
      VALUES (@asset_id, @task, @scheduled_for, @done)
    `);
    const info = stmt.run({ ...maint, done: maint.done ? 1 : 0 });
    return db.prepare('SELECT * FROM maintenance WHERE id = ?').get(info.lastInsertRowid);
  },

  markDone(id, db = getDatabase()) {
    return db.prepare('UPDATE maintenance SET done = 1 WHERE id = ?').run(id);
  },

  delete(id, db = getDatabase()) {
    return db.prepare('DELETE FROM maintenance WHERE id = ?').run(id);
  }
};
