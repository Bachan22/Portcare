import { getDatabase } from '../db/database.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { publish } from '../events.js';

function logAudit(db, actor, action, resource, details) {
  db.prepare(`
    INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, '127.0.0.1', ?)
  `).run(
    actor?.id || null,
    actor?.username || 'operator',
    actor?.role || 'admin',
    action,
    resource,
    details,
    new Date().toISOString()
  );
}

function formatWarehouse(w, db) {
  const containers = db.prepare("SELECT * FROM containers WHERE warehouse_id = ? AND ((direction != 'export' AND stage < 4) OR (direction = 'export' AND (export_stage IS NULL OR export_stage NOT IN ('export_on_vessel', 'exported')))) ORDER BY created_at ASC").all(w.id);
  const cap = w.capacity_units || 50;
  const base = w.base_load_units || 0;
  const usedUnits = Math.min(cap, base + containers.length);
  const utilPct = Math.min(100, Math.max(0, Math.round((usedUnits / cap) * 100)));
  const nowMs = Date.now();
  const enrichedContainers = containers.map(c => {
    const createdMs = c.created_at ? new Date(c.created_at).getTime() : nowMs;
    const dwellDays = Math.max(0, Number(((nowMs - createdMs) / 86400000).toFixed(1)));
    return { ...c, owner: c.ship_id, dwell_days: dwellDays };
  });
  return {
    ...w,
    capacity_units: cap,
    base_load_units: base,
    used_units: usedUnits,
    utilization_pct: utilPct,
    containers: enrichedContainers
  };
}

export const warehouseService = {
  getAllWithStats() {
    const db = getDatabase();
    const list = warehouseRepository.recomputeAllUtilizations(db);
    return list.map(w => formatWarehouse(w, db));
  },

  getDetails(id) {
    const db = getDatabase();
    warehouseRepository.recomputeAllUtilizations(db);
    const w = warehouseRepository.findById(id, db);
    if (!w) {
      const err = new Error(`Warehouse not found: ${id}`);
      err.status = 404;
      throw err;
    }
    return formatWarehouse(w, db);
  },

  inboundToWarehouse(warehouseId, containerIds = [], actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const w = warehouseRepository.findById(warehouseId, db);
      if (!w) {
        const err = new Error(`Warehouse not found: ${warehouseId}`);
        err.status = 404;
        throw err;
      }
      const ids = Array.isArray(containerIds) ? containerIds.filter(Boolean) : [];
      let moved = 0;
      if (ids.length > 0) {
        const stmt = db.prepare('UPDATE containers SET warehouse_id = ?, stage = 2, location = ? WHERE id = ? AND stage < 4');
        for (const cid of ids) {
          const info = stmt.run(w.id, w.name, cid);
          moved += info.changes || 0;
        }
      } else {
        // Move all discharged/quay import containers (stage 1..2) without a warehouse into this block
        const info = db.prepare("UPDATE containers SET warehouse_id = ?, stage = 2, location = ? WHERE warehouse_id IS NULL AND direction != 'export' AND stage IN (1, 2)").run(w.id, w.name);
        moved = info.changes || 0;
      }
      warehouseRepository.recomputeAllUtilizations(db);
      logAudit(db, actor, 'WAREHOUSE_INBOUND', w.name, `Moved ${moved} container(s) inbound to ${w.name}`);
      return { warehouse: formatWarehouse(warehouseRepository.findById(w.id, db), db), moved };
    });
    const res = execute();
    publish({ type: 'WAREHOUSE_UPDATED', entity: 'warehouse', id: warehouseId });
    return res;
  },

  moveBetweenBlocks(fromId, toId, containerIds = [], actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const fromW = warehouseRepository.findById(fromId, db);
      const toW = warehouseRepository.findById(toId, db);
      if (!fromW || !toW) {
        const err = new Error('Source or destination warehouse block not found');
        err.status = 404;
        throw err;
      }
      if (fromW.id === toW.id) {
        const err = new Error('Source and destination blocks must be different');
        err.status = 400;
        throw err;
      }
      const ids = Array.isArray(containerIds) ? containerIds.filter(Boolean) : [];
      let moved = 0;
      if (ids.length > 0) {
        const stmt = db.prepare('UPDATE containers SET warehouse_id = ?, location = ? WHERE id = ? AND warehouse_id = ?');
        for (const cid of ids) {
          const info = stmt.run(toW.id, toW.name, cid, fromW.id);
          moved += info.changes || 0;
        }
      } else {
        const info = db.prepare('UPDATE containers SET warehouse_id = ?, location = ? WHERE warehouse_id = ? AND stage < 4').run(toW.id, toW.name, fromW.id);
        moved += info.changes || 0;
        if (moved === 0 && (fromW.base_load_units || 0) > 0) {
          const shift = Math.min(fromW.base_load_units, 5);
          warehouseRepository.update(fromW.id, { base_load_units: fromW.base_load_units - shift }, db);
          warehouseRepository.update(toW.id, { base_load_units: (toW.base_load_units || 0) + shift }, db);
          moved = shift;
        }
      }
      warehouseRepository.recomputeAllUtilizations(db);
      logAudit(db, actor, 'WAREHOUSE_TRANSFER', `${fromW.name} -> ${toW.name}`, `Transferred ${moved} unit(s)`);
      return {
        from: formatWarehouse(warehouseRepository.findById(fromW.id, db), db),
        to: formatWarehouse(warehouseRepository.findById(toW.id, db), db),
        moved
      };
    });
    const res = execute();
    publish({ type: 'WAREHOUSE_UPDATED', entity: 'warehouse', id: fromId });
    return res;
  },

  dispatchFromWarehouse(warehouseId, { containerIds = [], mode = 'Road', destination = 'Pune', departs_at = '16:30', dispatchAll = false } = {}, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const w = warehouseRepository.findById(warehouseId, db);
      if (!w) {
        const err = new Error(`Warehouse not found: ${warehouseId}`);
        err.status = 404;
        throw err;
      }

      const blockConts = db.prepare("SELECT id FROM containers WHERE warehouse_id = ? AND direction != 'export' AND stage < 3").all(w.id);
      let targetIds = Array.isArray(containerIds) && containerIds.length ? containerIds : (dispatchAll ? blockConts.map(c => c.id) : []);
      let unitsDispatched = targetIds.length;

      const allDisp = dispatchRepository.findAll(db);
      const nextId = `DSP-${301 + allDisp.length}`;
      const cleanMode = mode === 'Rail' ? 'Rail' : 'Road';

      if (unitsDispatched === 0 && (w.base_load_units || 0) > 0) {
        // Dispatch base load units if no individual container rows are in this block
        const deduct = dispatchAll ? w.base_load_units : Math.min(w.base_load_units, 5);
        warehouseRepository.update(w.id, { base_load_units: Math.max(0, w.base_load_units - deduct) }, db);
        unitsDispatched = deduct;
      }

      const created = dispatchRepository.create({
        id: nextId,
        mode: cleanMode,
        destination: destination || 'Pune',
        departs_at: departs_at || '16:30',
        container_count: targetIds.length,
        status: 'Planned'
      }, db);

      if (targetIds.length > 0) {
        const stmt = db.prepare('UPDATE containers SET dispatch_id = ?, warehouse_id = NULL, stage = 3, location = ? WHERE id = ?');
        for (const cid of targetIds) {
          stmt.run(nextId, `Dispatch ${nextId}`, cid);
        }
      }

      warehouseRepository.recomputeAllUtilizations(db);
      logAudit(db, actor, 'WAREHOUSE_DISPATCH', w.name, `Created dispatch ${nextId} (${cleanMode} to ${created.destination}) for ${unitsDispatched} unit(s)`);
      return {
        dispatch: created,
        warehouse: formatWarehouse(warehouseRepository.findById(w.id, db), db),
        unitsDispatched
      };
    });
    const res = execute();
    publish({ type: 'WAREHOUSE_DISPATCHED', entity: 'warehouse', id: warehouseId });
    return res;
  },

  emptyBlock(warehouseId, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const w = warehouseRepository.findById(warehouseId, db);
      if (!w) {
        const err = new Error(`Warehouse not found: ${warehouseId}`);
        err.status = 404;
        throw err;
      }
      const conts = db.prepare('SELECT id FROM containers WHERE warehouse_id = ? AND stage < 4').all(w.id);
      if (conts.length > 0) {
        const allDisp = dispatchRepository.findAll(db);
        const nextId = `DSP-${301 + allDisp.length}`;
        dispatchRepository.create({
          id: nextId,
          mode: 'Road',
          destination: 'ICD Clearout',
          departs_at: 'Immediate',
          container_count: conts.length,
          status: 'Planned'
        }, db);
        db.prepare("UPDATE containers SET warehouse_id = NULL, dispatch_id = ?, stage = 3, location = 'In transit' WHERE warehouse_id = ? AND stage < 4").run(nextId, w.id);
      }
      warehouseRepository.update(w.id, { base_load_units: 0, utilization_pct: 0 }, db);
      warehouseRepository.recomputeAllUtilizations(db);
      logAudit(db, actor, 'WAREHOUSE_EMPTY', w.name, `Emptied block ${w.name} (${conts.length} container(s) cleared)`);
      return formatWarehouse(warehouseRepository.findById(w.id, db), db);
    });
    const res = execute();
    publish({ type: 'WAREHOUSE_EMPTIED', entity: 'warehouse', id: warehouseId });
    return res;
  }
};
