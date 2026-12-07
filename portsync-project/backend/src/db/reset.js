import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { getDatabase, closeDatabase, getLockFilePath } from './database.js';
import { migrate } from './migrate.js';
import { seed } from './seed.js';

export function reset(db = getDatabase()) {
  seed(db);
}

// Allow direct CLI run: npm run db:reset
if (process.argv[1] && process.argv[1].endsWith('reset.js')) {
  try {
    closeDatabase();
    const resolvedDb = path.isAbsolute(config.dbPath) ? config.dbPath : path.resolve(process.cwd(), config.dbPath);
    const dbFiles = [resolvedDb, `${resolvedDb}-wal`, `${resolvedDb}-shm`];

    if (fs.existsSync(resolvedDb)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupDir = path.resolve(path.dirname(resolvedDb), '../backups', `reset-${stamp}`);
      fs.mkdirSync(backupDir, { recursive: true });
      for (const f of dbFiles) {
        if (fs.existsSync(f)) {
          fs.copyFileSync(f, path.join(backupDir, path.basename(f)));
        }
      }
      console.log(`Backed up database to ${backupDir}`);
    }

    for (const f of [...dbFiles, getLockFilePath(resolvedDb)]) {
      if (fs.existsSync(f)) {
        fs.unlinkSync(f);
      }
    }

    const db = getDatabase(resolvedDb);
    migrate(db);
    seed(db);
    const integrity = db.prepare('PRAGMA integrity_check;').all();
    console.log('PRAGMA integrity_check:', integrity.map(r => r.integrity_check).join(', '));
    closeDatabase();
    console.log('Database reset, migrated, and re-seeded successfully.');
  } catch (err) {
    console.error('Reset failed:', err);
    process.exit(1);
  }
}
