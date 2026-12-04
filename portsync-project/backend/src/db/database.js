import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import { config } from '../config.js';

class SQLiteWrapper {
  constructor(dbPath) {
    this._db = new DatabaseSync(dbPath);
    this._inTransaction = false;
  }

  exec(sql) {
    return this._db.exec(sql);
  }

  prepare(sql) {
    const stmt = this._db.prepare(sql);
    try {
      stmt.setAllowBareNamedParameters(true);
    } catch {}
    return stmt;
  }

  pragma(sql) {
    return this._db.exec(`PRAGMA ${sql};`);
  }

  transaction(fn) {
    return (...args) => {
      if (this._inTransaction) {
        return fn(...args);
      }
      this._inTransaction = true;
      this._db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn(...args);
        this._db.exec('COMMIT');
        return result;
      } catch (err) {
        this._db.exec('ROLLBACK');
        throw err;
      } finally {
        this._inTransaction = false;
      }
    };
  }

  close() {
    this._db.close();
  }
}

let dbInstance = null;

export function getDatabase(dbPath = config.dbPath) {
  if (dbInstance) return dbInstance;

  const resolvedPath = path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), dbPath);
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  dbInstance = new SQLiteWrapper(resolvedPath);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');
  return dbInstance;
}

export function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
