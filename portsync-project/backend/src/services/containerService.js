import { getDatabase } from '../db/database.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { generateContainers } from '../db/seed.js';
import { publish } from '../events.js';

const STAGE_LOCATIONS = ['On ship', 'Yard', 'Quay', 'In transit', 'Delivered'];
const STAGE_NAMES = ['Waiting queue', 'Allocated', 'Loading slot', 'In transit', 'Delivered'];

export function normalizeContainerIds(body) {
  const b = body || {};
  const candidates = [b.container_ids, b.containerIds, b.ids, b.id, b.container_id, b.containerId];
  let raw = null;
  for (const c of candidates) {
    if (c !== undefined && c !== null) {
      raw = c;
      break;
    }
  }
  const arr = Array.isArray(raw) ? raw : (typeof raw === 'string' ? [raw] : []);
  const normalized = [...new Set(arr.map(v => (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : '').filter(Boolean))];
  if (normalized.length === 0) {
    const err = new Error('A non-empty list of container IDs is required (accepted fields: ids, container_ids, containerIds, id, container_id, containerId)');
    err.status = 400;
    throw err;
  }
  return normalized;
}

export const containerService = {
  getAll() {
    return containerRepository.findAll();
  },

  getById(id) {
    return containerRepository.findById(id);
  },

  search(query) {
    return containerRepository.search(query);
  },

  moveContainers({ ids, toStage, advanceEach = false, actor = null }) {
    if (!Array.isArray(ids) || ids.length === 0) {
      const err = new Error('ids must be a non-empty array of container IDs');
      err.status = 400;
      throw err;
    }

    const targetStage = advanceEach ? null : Number(toStage);
    if (!advanceEach && (!Number.isInteger(targetStage) || targetStage < 0 || targetStage > 4)) {
      const err = new Error('toStage must be an integer between 0 and 4');
      err.status = 400;
      throw err;
    }

    const db = getDatabase();

    const execute = db.transaction(() => {
      const updatedList = [];
      const stagesMoved = new Set();
      const nowIso = new Date().toISOString();

      for (const id of ids) {
        const container = containerRepository.findById(id, db);
        if (!container) {
          const err = new Error(`Container not found: ${id}`);
          err.status = 404;
          throw err;
        }

        if (
          actor &&
          actor.role === 'truck_driver' &&
          container.assigned_driver_name &&
          container.assigned_driver_name.toLowerCase() !== String(actor.full_name || '').toLowerCase()
        ) {
          const err = new Error(`Unauthorized: Container ${id} is claimed by ${container.assigned_driver_name}.`);
          err.status = 403;
          throw err;
        }

        const itemTargetStage = advanceEach ? (container.stage + 1) : targetStage;
        if (!Number.isInteger(itemTargetStage) || itemTargetStage > 4 || itemTargetStage !== container.stage + 1) {
          const err = new Error(
            `Invalid move for ${id}: containers can only move forward one stage at a time (currently ${STAGE_NAMES[container.stage]}, requested ${STAGE_NAMES[itemTargetStage] || itemTargetStage}).`
          );
          err.status = 400;
          throw err;
        }

        if (container.stage === 0 && itemTargetStage === 1) {
          const ship = shipRepository.findByName(container.ship_id, db);
          if (!ship || ship.status !== 'Docked') {
            const err = new Error(`Ship ${container.ship_id} must be allocated to a berth before moving containers to Allocated.`);
            err.status = 409;
            err.needsAllocation = true;
            err.shipId = container.ship_id;
            throw err;
          }
        }

        const nextLocation = itemTargetStage === 2 ? 'Quay' : STAGE_LOCATIONS[itemTargetStage];
        const updated = containerRepository.update(id, {
          stage: itemTargetStage,
          location: nextLocation
        }, db);
        stagesMoved.add(itemTargetStage);

        if (itemTargetStage === 3 || itemTargetStage === 4) {
          const tripStatus = itemTargetStage === 3 ? 'In Transit' : 'Delivered';
          if (itemTargetStage === 4) {
            db.prepare("UPDATE driver_trips SET status = ?, completed_at = COALESCE(completed_at, ?) WHERE container_id = ? AND status != 'Delivered'")
              .run(tripStatus, nowIso, id);
          } else {
            db.prepare("UPDATE driver_trips SET status = ?, started_at = COALESCE(started_at, ?) WHERE container_id = ? AND status NOT IN ('In Transit', 'Arrived', 'Delivered')")
              .run(tripStatus, nowIso, id);
          }
        }

        db.prepare(`
          INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
          VALUES (?, ?, ?, 'CONTAINER_MOVED', ?, ?, '127.0.0.1', ?)
        `).run(
          actor?.id || null,
          actor?.username || (actor?.full_name || 'operator'),
          actor?.role || 'operator',
          `CONTAINER:${id}`,
          `Moved ${id} to ${STAGE_NAMES[itemTargetStage]}`,
          nowIso
        );

        updatedList.push(updated);
      }

      warehouseRepository.recomputeAllUtilizations(db);
      return { updatedList, stagesMoved: [...stagesMoved] };
    });

    const { updatedList: updated, stagesMoved } = execute();
    publish({
      type: 'CONTAINERS_MOVED',
      entity: 'container',
      ids: updated.map(c => c.id),
      toStage: stagesMoved.length === 1 ? stagesMoved[0] : null
    });

    return {
      containers: updated,
      stageName: stagesMoved.length === 1 ? STAGE_NAMES[stagesMoved[0]] : 'next stage',
      mixedStages: stagesMoved.length > 1
    };
  },

  claimContainers({ containerIds, driverName, driverId, actor, atomic = false }) {
    if (!Array.isArray(containerIds) || containerIds.length === 0) {
      const err = new Error('containerIds must be a non-empty array of container IDs');
      err.status = 400;
      throw err;
    }

    const uniqueIds = [...new Set(containerIds.map(id => String(id || '').trim()).filter(Boolean))];
    if (uniqueIds.length === 0) {
      const err = new Error('containerIds must contain at least one valid container ID');
      err.status = 400;
      throw err;
    }

    const db = getDatabase();
    let resolvedDriverName = String(driverName || '').trim();
    if (!resolvedDriverName && driverId) {
      const byId = db.prepare('SELECT name FROM drivers WHERE id = ?').get(String(driverId).trim());
      if (byId) resolvedDriverName = byId.name;
    }
    const targetDriverName = resolvedDriverName || String((actor && actor.full_name) || '').trim();
    if (!targetDriverName) {
      const err = new Error('Authenticated driver identity is required');
      err.status = 400;
      throw err;
    }

    const execute = db.transaction(() => {
      const driverRow = db.prepare('SELECT * FROM drivers WHERE name = ? COLLATE NOCASE').get(targetDriverName);
      if (driverRow && driverRow.duty === 'Off duty') {
        const err = new Error(`Driver ${driverRow.name} is currently Off duty and cannot claim containers.`);
        err.status = 409;
        throw err;
      }

      const nowIso = new Date().toISOString();
      const claimed = [];
      const failed = [];
      const results = [];

      if (atomic) {
        for (const id of uniqueIds) {
          const container = containerRepository.findById(id, db);
          if (!container) {
            failed.push({ id, ok: false, status: 'not_found', reason: `Container ${id} not found` });
            continue;
          }
          if (container.direction === 'export') {
            failed.push({ id, ok: false, status: 'ineligible', reason: `Container ${id} is an export container outside driver haulage queue` });
            continue;
          }
          if (container.assigned_driver_name) {
            const isSameDriver = container.assigned_driver_name.toLowerCase() === targetDriverName.toLowerCase();
            failed.push({
              id,
              ok: false,
              status: isSameDriver ? 'already_claimed_by_you' : 'already_claimed',
              reason: isSameDriver ? `Container ${id} was already claimed by you` : `Container ${id} is already claimed by ${container.assigned_driver_name}`,
              assigned_driver_name: container.assigned_driver_name
            });
            continue;
          }
          if (container.stage !== 1) {
            failed.push({ id, ok: false, status: 'unavailable', reason: `Container ${id} is no longer eligible (current stage: ${STAGE_NAMES[container.stage] || container.stage})` });
            continue;
          }
          const ship = container.ship_id ? shipRepository.findByName(container.ship_id, db) : null;
          if (container.ship_id && (!ship || ship.status !== 'Docked')) {
            failed.push({ id, ok: false, status: 'ineligible', reason: `Vessel ${container.ship_id} must be Docked before claiming container ${id}` });
          }
        }
        if (failed.length > 0) {
          return {
            driverId: driverRow ? driverRow.id : null,
            claimedBy: targetDriverName,
            claimed: [],
            failed,
            results: failed
          };
        }
      }

      const updateStmt = db.prepare(`
        UPDATE containers
        SET stage = 2,
            location = ?,
            assigned_driver_id = ?,
            assigned_driver_name = ?,
            claimed_at = ?
        WHERE id = ?
          AND stage = 1
          AND (assigned_driver_name IS NULL OR assigned_driver_name = '')
          AND direction != 'export'
      `);

      const defaultVehicle = db.prepare("SELECT id FROM vehicles WHERE status != 'Maintenance' ORDER BY CASE WHEN status = 'Idle' THEN 0 ELSE 1 END, id ASC LIMIT 1").get();
      const vehicleId = defaultVehicle ? defaultVehicle.id : 'TRK-101';

      for (const id of uniqueIds) {
        const container = containerRepository.findById(id, db);
        if (!container) {
          const entry = { id, ok: false, status: 'not_found', reason: `Container ${id} not found` };
          failed.push(entry);
          results.push(entry);
          continue;
        }

        if (container.direction === 'export') {
          const entry = { id, ok: false, status: 'ineligible', reason: `Container ${id} is an export container outside driver haulage queue` };
          failed.push(entry);
          results.push(entry);
          continue;
        }

        if (container.assigned_driver_name) {
          const isSameDriver = container.assigned_driver_name.toLowerCase() === targetDriverName.toLowerCase();
          const entry = {
            id,
            ok: false,
            status: isSameDriver ? 'already_claimed_by_you' : 'already_claimed',
            reason: isSameDriver
              ? `Container ${id} was already claimed by you`
              : `Container ${id} is already claimed by ${container.assigned_driver_name}`,
            assigned_driver_name: container.assigned_driver_name
          };
          failed.push(entry);
          results.push(entry);
          continue;
        }

        if (container.stage !== 1) {
          const entry = {
            id,
            ok: false,
            status: 'unavailable',
            reason: `Container ${id} is no longer eligible (current stage: ${STAGE_NAMES[container.stage] || container.stage})`
          };
          failed.push(entry);
          results.push(entry);
          continue;
        }

        const ship = container.ship_id ? shipRepository.findByName(container.ship_id, db) : null;
        if (container.ship_id && (!ship || ship.status !== 'Docked')) {
          const entry = {
            id,
            ok: false,
            status: 'ineligible',
            reason: `Vessel ${container.ship_id} must be Docked before claiming container ${id}`
          };
          failed.push(entry);
          results.push(entry);
          continue;
        }

        const nextLocation = (ship && ship.berth_id) ? `Quay ${ship.berth_id}` : 'Quay';
        const upd = updateStmt.run(nextLocation, driverRow ? driverRow.id : null, targetDriverName, nowIso, id);
        if (!upd || upd.changes !== 1) {
          const entry = {
            id,
            ok: false,
            status: 'conflict',
            reason: `Container ${id} was concurrently claimed by another driver`
          };
          failed.push(entry);
          results.push(entry);
          continue;
        }

        const updated = containerRepository.findById(id, db);

        if (driverRow) {
          const existingTrip = db.prepare("SELECT id FROM driver_trips WHERE container_id = ? AND status != 'Delivered'").get(id);
          if (!existingTrip) {
            let seq = (db.prepare('SELECT COUNT(*) as cnt FROM driver_trips').get()?.cnt || 0) + 101;
            let tripId = `TRP-${seq}`;
            while (db.prepare('SELECT 1 FROM driver_trips WHERE id = ?').get(tripId)) {
              seq++;
              tripId = `TRP-${seq}`;
            }
            const wh = container.warehouse_id
              ? db.prepare('SELECT name FROM warehouses WHERE id = ?').get(container.warehouse_id)
              : null;
            db.prepare(`
              INSERT INTO driver_trips (id, driver_id, driver_name, vehicle_id, container_id, pickup_location, dropoff_location, status, assigned_at, started_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'Accepted', ?, ?)
            `).run(
              tripId,
              driverRow.id,
              targetDriverName,
              vehicleId,
              id,
              `${nextLocation} (Quayside)`,
              wh ? wh.name : 'Yard Storage',
              nowIso,
              nowIso
            );
          }
        }

        claimed.push(updated);
        results.push({ id, ok: true, status: 'claimed', container: updated });
      }

      if (claimed.length > 0) {
        warehouseRepository.recomputeAllUtilizations(db);
        const auditStmt = db.prepare(`
          INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
          VALUES (?, ?, ?, 'CONTAINERS_CLAIMED', ?, ?, '127.0.0.1', ?)
        `);
        for (const c of claimed) {
          auditStmt.run(
            actor?.id || null,
            actor?.username || targetDriverName,
            actor?.role || 'truck_driver',
            `CONTAINER:${c.id}`,
            `${targetDriverName} claimed ${c.id}`,
            nowIso
          );
        }
      }

      return {
        driverId: driverRow ? driverRow.id : null,
        claimedBy: targetDriverName,
        claimed,
        failed,
        results
      };
    });

    const outcome = execute();
    if (outcome.claimed.length > 0) {
      publish({
        type: 'CONTAINERS_CLAIMED',
        entity: 'container',
        ids: outcome.claimed.map(c => c.id),
        claimedBy: outcome.claimedBy,
        claimedByUsername: actor?.username || null,
        driverId: outcome.driverId,
        toStage: 2
      });
    }

    return outcome;
  },

  advanceContainer(id) {
    const container = containerRepository.findById(id);
    if (!container) {
      const err = new Error(`Container not found: ${id}`);
      err.status = 404;
      throw err;
    }
    if (container.stage >= 4) {
      return {
        container,
        stageName: STAGE_NAMES[container.stage]
      };
    }

    const res = this.moveContainers({ ids: [id], toStage: container.stage + 1 });
    return {
      container: res.containers[0],
      stageName: res.stageName
    };
  },

  addContainer({ shipName, cargoType = 'General', priority = 'Medium' }) {
    const db = getDatabase();

    const execute = db.transaction(() => {
      const ship = shipRepository.findByName(shipName, db);
      if (!ship) {
        const err = new Error(`Ship not found: ${shipName}`);
        err.status = 404;
        throw err;
      }

      const stage = ship.status === 'Docked' ? 1 : 0;
      const location = ship.status === 'Docked' ? `Berth ${ship.berth_id}` : 'On ship';
      const newContainers = generateContainers(shipName, 1, cargoType, priority, stage, location);
      containerRepository.create(newContainers[0], db);
      return newContainers[0];
    });

    const created = execute();
    publish({ type: 'CONTAINER_ADDED', entity: 'container', id: created.id });
    return created;
  }
};
