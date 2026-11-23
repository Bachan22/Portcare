import { getDatabase } from '../db/database.js';
import { berthRepository } from '../repositories/berthRepository.js';
import { publish } from '../events.js';

export const berthService = {
  getAll() {
    return berthRepository.findAll();
  },

  toggleBerth(id) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const berth = berthRepository.findById(id, db);
      if (!berth) {
        const err = new Error(`Berth not found: ${id}`);
        err.status = 404;
        throw err;
      }
      if (berth.status === 'Occupied') {
        const err = new Error(`Berth ${id} is occupied and cannot be toggled.`);
        err.status = 409;
        throw err;
      }
      const nextStatus = berth.status === 'Vacant' ? 'Maintenance' : 'Vacant';
      return berthRepository.update(id, { status: nextStatus }, db);
    });

    const updated = execute();
    publish({ type: 'BERTH_UPDATED', entity: 'berth', id: updated.id });
    return updated;
  }
};
