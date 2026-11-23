import { getDatabase } from '../db/database.js';

export const kpiRepository = {
  getLatest(db = getDatabase()) {
    return db.prepare('SELECT * FROM kpi_history ORDER BY id DESC LIMIT 1').get();
  },

  getRecentTrend(limit = 12, db = getDatabase()) {
    const rows = db.prepare('SELECT * FROM kpi_history ORDER BY id DESC LIMIT ?').all(limit);
    return rows.reverse();
  },

  add(entry, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO kpi_history (recorded_at, turnaround_min, health_score)
      VALUES (@recorded_at, @turnaround_min, @health_score)
    `);
    return stmt.run({
      recorded_at: entry.recorded_at || new Date().toISOString(),
      turnaround_min: entry.turnaround_min,
      health_score: entry.health_score
    });
  }
};
