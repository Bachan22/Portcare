import { getDatabase } from '../db/database.js';

export const driverRepository = {
  findAll(db = getDatabase()) {
    return db.prepare('SELECT * FROM drivers ORDER BY id ASC').all();
  },

  findById(id, db = getDatabase()) {
    return db.prepare('SELECT * FROM drivers WHERE id = ? OR name = ? COLLATE NOCASE').get(id, id);
  },

  findByName(name, db = getDatabase()) {
    return db.prepare('SELECT * FROM drivers WHERE name = ? COLLATE NOCASE').get(name);
  },

  create(driver, db = getDatabase()) {
    const stmt = db.prepare(`
      INSERT INTO drivers (name, duty, hours_today, trips, skill)
      VALUES (@name, @duty, @hours_today, @trips, @skill)
    `);
    const info = stmt.run(driver);
    return db.prepare('SELECT * FROM drivers WHERE id = ?').get(info.lastInsertRowid);
  },

  update(id, fields, db = getDatabase()) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.findById(id, db);
    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    const stmt = db.prepare(`UPDATE drivers SET ${setClause} WHERE id = @id OR name = @id COLLATE NOCASE`);
    stmt.run({ ...fields, id });
    return this.findById(id, db);
  }
};
