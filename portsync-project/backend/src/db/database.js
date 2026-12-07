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

function resolveDbPath(dbPath = config.dbPath) {
  return path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), dbPath);
}

export function getLockFilePath(dbPath = config.dbPath) {
  return `${resolveDbPath(dbPath)}.lock`;
}

export function acquireDbLock(dbPath = config.dbPath) {
  const lockPath = getLockFilePath(dbPath);
  const dir = path.dirname(lockPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (fs.existsSync(lockPath)) {
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
    const existingPid = parseInt(raw, 10);
    if (Number.isInteger(existingPid) && existingPid > 0 && existingPid !== process.pid) {
      let alive = false;
      try {
        process.kill(existingPid, 0);
        alive = true;
      } catch (e) {
        if (e && e.code === 'EPERM') alive = true;
      }
      if (alive) {
        throw new Error(`Another PortSync server (PID ${existingPid}) is already running on ${resolveDbPath(dbPath)}. Stop it before starting a second instance.`);
      }
    }
  }
  fs.writeFileSync(lockPath, String(process.pid), 'utf8');
  return lockPath;
}

export function releaseDbLock(dbPath = config.dbPath) {
  const lockPath = getLockFilePath(dbPath);
  try {
    if (fs.existsSync(lockPath)) {
      const raw = fs.readFileSync(lockPath, 'utf8').trim();
      if (!raw || parseInt(raw, 10) === process.pid) {
        fs.unlinkSync(lockPath);
      }
    }
  } catch {}
}

export function getDatabase(dbPath = config.dbPath) {
  if (dbInstance) return dbInstance;

  const resolvedPath = resolveDbPath(dbPath);
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  dbInstance = new SQLiteWrapper(resolvedPath);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('synchronous = NORMAL');
  dbInstance.pragma('busy_timeout = 5000');
  dbInstance.pragma('foreign_keys = ON');
  return dbInstance;
}

export function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
