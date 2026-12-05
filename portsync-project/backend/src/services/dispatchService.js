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
        const stmt = db.prepare("UPDATE containers SET dispatch_id = ? WHERE id = ? AND direction != 'export'");
        for (const cid of linkedIds) {
          stmt.run(nextId, cid);
        }
        const actualCount = db.prepare('SELECT COUNT(*) as cnt FROM containers WHERE dispatch_id = ?').get(nextId).cnt;
        dispatchRepository.update(nextId, { container_count: actualCount }, db);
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
  },

  advanceDispatch(id, targetStatus = null, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const disp = dispatchRepository.findById(id, db);
      if (!disp) {
        const err = new Error(`Dispatch not found: ${id}`);
        err.status = 404;
        throw err;
      }

      const nextMap = {
        Planned: 'Loading',
        Scheduled: 'Loading',
        Delayed: 'Loading',
        Loading: 'En Route',
        'En Route': 'Delivered',
        Departed: 'Delivered'
      };
      const next = targetStatus || nextMap[disp.status] || 'Delivered';
      const updated = dispatchRepository.update(id, { status: next }, db);

      if (next === 'En Route' || next === 'Departed') {
        db.prepare(`
          UPDATE containers SET stage = 3, location = 'In transit'
          WHERE dispatch_id = ? AND stage < 3
        `).run(id);
      } else if (next === 'Delivered') {
        db.prepare(`
          UPDATE containers SET stage = 4, location = 'Delivered'
          WHERE dispatch_id = ? AND stage < 4
        `).run(id);
        // Free any Moving vehicle & active driver trips linked to this dispatch's containers
        const linkedContIds = db.prepare('SELECT id FROM containers WHERE dispatch_id = ?').all(id).map(c => c.id);
        for (const cid of linkedContIds) {
          const trip = db.prepare("SELECT * FROM driver_trips WHERE container_id = ? AND status != 'Delivered'").get(cid);
          if (trip) {
            db.prepare("UPDATE driver_trips SET status = 'Delivered', completed_at = ? WHERE id = ?").run(new Date().toISOString(), trip.id);
            db.prepare("UPDATE vehicles SET status = 'Idle' WHERE id = ? AND status = 'Moving'").run(trip.vehicle_id);
            db.prepare("UPDATE drivers SET duty = 'Available' WHERE name = ? COLLATE NOCASE AND duty = 'On trip'").run(trip.driver_name);
          }
        }
      }

      warehouseRepository.recomputeAllUtilizations(db);
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'DISPATCH_STATUS', ?, ?, '127.0.0.1', ?)
      `).run(
        actor?.id || null,
        actor?.username || 'operator',
        actor?.role || 'dispatch_manager',
        id,
        `Dispatch ${id} (${disp.destination}) transitioned ${disp.status} -> ${next}`,
        new Date().toISOString()
      );
      return updated;
    });

    const updated = execute();
    publish({ type: 'DISPATCH_UPDATED', entity: 'dispatch', id: updated.id });
    return updated;
  }
};
