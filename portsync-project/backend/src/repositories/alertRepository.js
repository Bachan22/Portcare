import { getDatabase } from '../db/database.js';

export const alertRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM alerts WHERE dismissed = 0 ORDER BY id DESC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  },

  create(alert, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO alerts (level, message, created_at, dismissed)
      VALUES (@level, @message, @created_at, @dismissed)
    `);
    const info = stmt.run({
      ...alert,
      created_at: alert.created_at || new Date().toISOString(),
      dismissed: 0
    });
    return db.prepare('SELECT * FROM alerts WHERE id = ?').get(info.lastInsertRowid);
  },

  dismiss(id, db = getDatabase()) {
    return db.prepare('UPDATE alerts SET dismissed = 1 WHERE id = ?').run(id);
  }
};
