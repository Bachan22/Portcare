import { getDatabase } from './database.js';
import { seed } from './seed.js';

export function reset(db = getDatabase()) {
  seed(db);
}

// Allow direct CLI run: npm run db:reset
if (process.argv[1] && process.argv[1].endsWith('reset.js')) {
  try {
    const db = getDatabase();
    reset(db);
    console.log('Database reset and re-seeded successfully.');
  } catch (err) {
    console.error('Reset failed:', err);
    process.exit(1);
  }
}
