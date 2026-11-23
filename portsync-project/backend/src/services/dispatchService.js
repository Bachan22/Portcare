import { getDatabase } from '../db/database.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { publish } from '../events.js';

export const dispatchService = {
  getAll() {
    return dispatchRepository.findAll();
  },

  addDispatch({ route, departs_at = '16:00', container_count = 10 }) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const all = dispatchRepository.findAll(db);
      const nextId = `DSP-${301 + all.length}`;

      let mode = 'Road';
      let to = route;
      const idx = route.indexOf(' to ');
      if (idx !== -1) {
        mode = route.slice(0, idx);
        to = route.slice(idx + 4);
      }

      return dispatchRepository.create({
        id: nextId,
        mode: mode === 'Rail' ? 'Rail' : 'Road',
        destination: to,
        departs_at,
        container_count: parseInt(container_count, 10) || 1,
        status: 'Scheduled'
      }, db);
    });

    const created = execute();
    publish({ type: 'DISPATCH_ADDED', entity: 'dispatch', id: created.id });
    return created;
  },

  departDispatch(id) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const disp = dispatchRepository.findById(id, db);
      if (!disp) {
        const err = new Error(`Dispatch not found: ${id}`);
        err.status = 404;
        throw err;
      }
      return dispatchRepository.update(id, { status: 'Departed' }, db);
    });

    const updated = execute();
    publish({ type: 'DISPATCH_DEPARTED', entity: 'dispatch', id: updated.id });
    return updated;
  }
};
