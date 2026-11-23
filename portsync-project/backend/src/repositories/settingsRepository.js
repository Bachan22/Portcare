import { getDatabase } from '../db/database.js';

export const settingsRepository = {
  getAll(db = getDatabase()) {
    const rows = db.prepare('SELECT * FROM settings').all();
    const map = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return map;
  },

  get(key, db = getDatabase()) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : null;
  },

  set(key, value, db = getDatabase()) {
    return db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, String(value));
  }
};
