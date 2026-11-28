import { getDatabase } from '../db/database.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { publish } from '../events.js';

export const dispatchService = {
  getAll() {
    return dispatchRepository.findAll();
  },

  addDispatch({ route, departs_at = '16:00', container_ids = [] }) {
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

      const linkedIds = Array.isArray(container_ids) ? container_ids : [];
      const created = dispatchRepository.create({
        id: nextId,
        mode: mode === 'Rail' ? 'Rail' : 'Road',
        destination: to,
        departs_at,
        container_count: linkedIds.length,
        status: 'Scheduled'
      }, db);

      if (linkedIds.length > 0) {
        const stmt = db.prepare('UPDATE containers SET dispatch_id = ? WHERE id = ?');
        for (const cid of linkedIds) {
          stmt.run(nextId, cid);
        }
      }

      return created;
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

      const updated = dispatchRepository.update(id, { status: 'Departed' }, db);

      // Move all linked containers that are not yet In transit or Delivered to stage 3 (In transit)
      db.prepare(`
        UPDATE containers
        SET stage = 3, location = 'In transit'
        WHERE dispatch_id = ? AND stage < 3
      `).run(id);

      warehouseRepository.recomputeAllUtilizations(db);
      return updated;
    });

    const updated = execute();
    publish({ type: 'DISPATCH_DEPARTED', entity: 'dispatch', id: updated.id });
    return updated;
  }
};
