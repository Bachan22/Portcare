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
  },

  recomputeAllUtilizations(db = getDatabase()) {
    const warehouses = this.findAll(db);
    const countStmt = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE warehouse_id = ? AND ((direction != 'export' AND stage < 4) OR (direction = 'export' AND (export_stage IS NULL OR export_stage NOT IN ('export_on_vessel', 'exported'))))");
    const updStmt = db.prepare('UPDATE warehouses SET utilization_pct = ? WHERE id = ?');
    for (const w of warehouses) {
      const assigned = countStmt.get(w.id).cnt || 0;
      const cap = w.capacity_units || 50;
      const base = w.base_load_units || 0;
      const pct = Math.min(100, Math.max(0, Math.round(((base + assigned) / cap) * 100)));
      updStmt.run(pct, w.id);
    }
    return this.findAll(db);
  }
};
