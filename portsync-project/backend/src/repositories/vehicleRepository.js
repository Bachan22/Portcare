import { getDatabase } from '../db/database.js';

export const vehicleRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM vehicles ORDER BY id ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  },

  create(vehicle, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO vehicles (id, fuel_pct, health_pct, status, distance_km, fuel_used_l)
      VALUES (@id, @fuel_pct, @health_pct, @status, @distance_km, @fuel_used_l)
    `);
    stmt.run(vehicle);
    return this.findById(vehicle.id, db);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE vehicles SET ${setClause} WHERE id = @id`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  }
};
