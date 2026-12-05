import { getDatabase } from '../db/database.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { allocationRepository } from '../repositories/allocationRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { publish } from '../events.js';

const autoTimers = new Map();
let exportSeq = Math.floor(Date.now() % 10000);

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

function getEffectiveExportPhase(ship, db) {
  if (ship.export_phase && ship.export_phase !== 'none') return ship.export_phase;
  const onboardImport = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE ship_id = ? AND direction != 'export' AND stage = 0").get(ship.name).cnt;
  if (ship.status === 'Docked' && onboardImport === 0) return 'discharged';
  return 'none';
}

export const exportService = {
  getOverview() {
    const db = getDatabase();
    warehouseRepository.recomputeAllUtilizations(db);
    const allConts = containerRepository.findAll(db);
    const exportConts = allConts.filter(c => c.direction === 'export');
    const dockedShips = shipRepository.findAll(db).filter(s => s.status === 'Docked').map(s => {
      const phase = getEffectiveExportPhase(s, db);
      const booked = exportConts.filter(c => c.booked_vessel_id === s.name && c.export_stage !== 'exported');
      const onboard = booked.filter(c => c.export_stage === 'export_on_vessel');
      const queued = booked.filter(c => c.export_stage !== 'export_on_vessel');
      const alloc = allocationRepository.findByShip(s.name, db);
      const crane = alloc && alloc.crane_id ? craneRepository.findById(alloc.crane_id, db) : null;
      const vehicle = alloc && alloc.vehicle_id ? vehicleRepository.findById(alloc.vehicle_id, db) : null;
      return {
        id: s.id,
        name: s.name,
        berth_id: s.berth_id,
        priority: s.priority,
        cargo_type: s.cargo_type,
        capacity_teu: s.capacity_teu || 24,
        export_phase: phase,
        booked_count: booked.length,
        onboard_count: onboard.length,
        queue_count: queued.length,
        crane_id: crane ? crane.id : null,
        crane_status: crane ? crane.status : null,
        vehicle_id: vehicle ? vehicle.id : null,
        vehicle_status: vehicle ? vehicle.status : null,
        auto_loading: autoTimers.has(s.name)
      };
    });

    const warehouses = warehouseRepository.findAll(db).map(w => {
      const assigned = allConts.filter(c => c.warehouse_id === w.id && ((c.direction !== 'export' && c.stage < 4) || (c.direction === 'export' && c.export_stage !== 'export_on_vessel' && c.export_stage !== 'exported'))).length;
      const cap = w.capacity_units || 50;
      const base = w.base_load_units || 0;
      const used = Math.min(cap, base + assigned);
      return {
        ...w,
        capacity_units: cap,
        used_units: used,
        utilization_pct: Math.min(100, Math.max(0, Math.round((used / cap) * 100)))
      };
    });

    const exportedCount = exportConts.filter(c => c.export_stage === 'exported').length;
    return {
      containers: exportConts,
      vessels: dockedShips,
      blocks: warehouses,
      exportedCount
    };
  },

  createExportContainers({ count = 1, cargo_type = 'General', destination_port = 'Rotterdam', block_id, origin = 'Inland ICD' }, actor = null) {
    const db = getDatabase();
    const n = Math.max(1, Math.min(20, parseInt(count, 10) || 1));

    const execute = db.transaction(() => {
      warehouseRepository.recomputeAllUtilizations(db);
      const block = block_id ? warehouseRepository.findById(block_id, db) : warehouseRepository.findAll(db)[0];
      if (!block) {
        const err = new Error('Storage block not found');
        err.status = 404;
        throw err;
      }

      const assigned = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE warehouse_id = ? AND ((direction != 'export' AND stage < 4) OR (direction = 'export' AND (export_stage IS NULL OR export_stage NOT IN ('export_on_vessel', 'exported'))))").get(block.id).cnt || 0;
      const cap = block.capacity_units || 50;
      const used = (block.base_load_units || 0) + assigned;
      if (used + n > cap) {
        const err = new Error(`${block.name} only has ${Math.max(0, cap - used)} unit(s) free (requested ${n}).`);
        err.status = 409;
        throw err;
      }

      const now = new Date().toISOString();
      const created = [];
      for (let i = 0; i < n; i++) {
        exportSeq++;
        const id = `EXPU${1000000 + ((Date.now() + exportSeq * 19 + i) % 8900000)}`;
        const row = containerRepository.create({
          id,
          bill_of_lading: `EXP-BL-${10000 + (exportSeq % 89000)}`,
          booking_no: `EXP-BK-${2000 + (exportSeq % 89000)}`,
          ship_id: null,
          stage: 1,
          priority: 'Medium',
          location: block.name,
          cargo_type: cargo_type || 'General',
          created_at: now,
          warehouse_id: block.id,
          direction: 'export',
          origin: origin || 'Inland ICD',
          destination_port: destination_port || 'Rotterdam',
          booked_vessel_id: null,
          export_stage: 'export_in_yard'
        }, db);
        created.push(row);
      }

      warehouseRepository.recomputeAllUtilizations(db);
      logAudit(db, actor, 'EXPORT_CONTAINER_CREATED', block.name, `Created ${created.length} export container(s) to ${destination_port} in ${block.name}`);
      return { containers: created, block: warehouseRepository.findById(block.id, db) };
    });

    const result = execute();
    publish({ type: 'EXPORT_CONTAINERS_ADDED', entity: 'container', count: result.containers.length });
    return result;
  },

  generateSampleExportCargo(count = 4, actor = null) {
    const db = getDatabase();
    const n = Math.max(1, Math.min(12, parseInt(count, 10) || 4));
    warehouseRepository.recomputeAllUtilizations(db);
    const warehouses = warehouseRepository.findAll(db);
    let chosen = null;
    for (const w of warehouses) {
      const assigned = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE warehouse_id = ? AND ((direction != 'export' AND stage < 4) OR (direction = 'export' AND (export_stage IS NULL OR export_stage NOT IN ('export_on_vessel', 'exported'))))").get(w.id).cnt || 0;
      const cap = w.capacity_units || 50;
      const used = (w.base_load_units || 0) + assigned;
      if (used + n <= cap) {
        chosen = w;
        break;
      }
    }
    if (!chosen) {
      const err = new Error('No warehouse block has enough free capacity for sample export cargo');
      err.status = 409;
      throw err;
    }

    const ports = ['Rotterdam', 'Singapore', 'Jebel Ali', 'Colombo'];
    const cargos = ['General', 'Reefer', 'Machinery', 'Textiles'];
    const created = [];
    for (let i = 0; i < n; i++) {
      const res = this.createExportContainers({
        count: 1,
        cargo_type: cargos[i % cargos.length],
        destination_port: ports[i % ports.length],
        block_id: chosen.id,
        origin: 'Pune ICD'
      }, actor);
      created.push(...res.containers);
    }
    return { containers: created, block: warehouseRepository.findById(chosen.id, db) };
  },

  bookContainers({ vessel_id, container_ids }, actor = null) {
    if (!vessel_id) {
      const err = new Error('vessel_id is required');
      err.status = 400;
      throw err;
    }
    if (!Array.isArray(container_ids) || container_ids.length === 0) {
      const err = new Error('container_ids must be a non-empty array');
      err.status = 400;
      throw err;
    }

    const db = getDatabase();
    const execute = db.transaction(() => {
      const ship = shipRepository.findById(vessel_id, db);
      if (!ship || ship.status !== 'Docked') {
        const err = new Error('Vessel must be docked at a berth to book export cargo');
        err.status = 409;
        throw err;
      }
      const phase = getEffectiveExportPhase(ship, db);
      if (phase === 'none') {
        const err = new Error(`Vessel ${ship.name} still has import containers onboard. Discharge it first.`);
        err.status = 409;
        throw err;
      }

      const cap = ship.capacity_teu || 24;
      const alreadyBooked = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage != 'exported'").get(ship.name).cnt;
      if (alreadyBooked + container_ids.length > cap) {
        const err = new Error(`Vessel ${ship.name} capacity exceeded (${alreadyBooked} booked + ${container_ids.length} requested > ${cap} limit).`);
        err.status = 409;
        throw err;
      }

      const booked = [];
      for (const cid of container_ids) {
        const c = containerRepository.findById(cid, db);
        if (!c || c.direction !== 'export') {
          const err = new Error(`Invalid export container: ${cid}`);
          err.status = 400;
          throw err;
        }
        if (c.export_stage !== 'export_in_yard') {
          const err = new Error(`Container ${cid} is already ${c.export_stage}`);
          err.status = 409;
          throw err;
        }
        const updated = containerRepository.update(cid, {
          booked_vessel_id: ship.name,
          ship_id: ship.name
        }, db);
        booked.push(updated);
      }

      if (ship.export_phase === 'none' || ship.export_phase === 'ready_to_depart') {
        shipRepository.update(ship.name, { export_phase: 'discharged' }, db);
      }

      logAudit(db, actor, 'EXPORT_BOOKED', ship.name, `Booked ${booked.length} export container(s) onto ${ship.name}`);
      return { ship: shipRepository.findByName(ship.name, db), booked };
    });

    const result = execute();
    publish({ type: 'EXPORT_BOOKED', entity: 'ship', id: result.ship.name, count: result.booked.length });
    return result;
  },

  startLoading(vessel_id, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const ship = shipRepository.findById(vessel_id, db);
      if (!ship || ship.status !== 'Docked') {
        const err = new Error('Vessel must be docked at a berth to start loading');
        err.status = 409;
        throw err;
      }
      const queued = db.prepare("SELECT * FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage IN ('export_in_yard', 'export_at_dock') ORDER BY ROWID ASC").all(ship.name);
      if (queued.length === 0) {
        const err = new Error(`No booked export containers in queue for ${ship.name}`);
        err.status = 400;
        throw err;
      }
      shipRepository.update(ship.name, { export_phase: 'loading' }, db);
      logAudit(db, actor, 'EXPORT_LOAD_STARTED', ship.name, `Started export loading (${queued.length} container(s) in queue)`);
      return { ship: shipRepository.findByName(ship.name, db), queue: queued };
    });

    const result = execute();
    publish({ type: 'EXPORT_LOAD_STARTED', entity: 'ship', id: result.ship.name, queueCount: result.queue.length });
    return result;
  },

  stepLoad(vessel_id, actor = null) {
    const db = getDatabase();
    let eventPayload = null;
    let loadDone = false;

    const execute = db.transaction(() => {
      const ship = shipRepository.findById(vessel_id, db);
      if (!ship || ship.status !== 'Docked') {
        const err = new Error('Vessel must be docked at a berth to load cargo');
        err.status = 409;
        throw err;
      }

      const alloc = allocationRepository.findByShip(ship.name, db);
      if (!alloc || !alloc.crane_id || !alloc.vehicle_id) {
        const err = new Error(`No crane and truck assigned to ${ship.name}'s berth`);
        err.status = 409;
        throw err;
      }
      const crane = craneRepository.findById(alloc.crane_id, db);
      const vehicle = vehicleRepository.findById(alloc.vehicle_id, db);
      if (!crane || crane.status === 'Maintenance') {
        const err = new Error(`Assigned crane ${alloc.crane_id} is unavailable (${crane ? crane.status : 'missing'})`);
        err.status = 409;
        throw err;
      }
      if (!vehicle || vehicle.status === 'Maintenance') {
        const err = new Error(`Assigned truck ${alloc.vehicle_id} is unavailable (${vehicle ? vehicle.status : 'missing'})`);
        err.status = 409;
        throw err;
      }

      const nextCont = db.prepare("SELECT * FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage IN ('export_in_yard', 'export_at_dock') ORDER BY ROWID ASC LIMIT 1").get(ship.name);
      if (!nextCont) {
        const err = new Error(`No remaining export containers in loading queue for ${ship.name}`);
        err.status = 400;
        throw err;
      }

      // Advance block -> truck -> crane -> vessel
      containerRepository.update(nextCont.id, {
        export_stage: 'export_at_dock',
        location: `Truck ${vehicle.id} -> Crane ${crane.id}`
      }, db);

      const onboardBefore = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage = 'export_on_vessel'").get(ship.name).cnt;

      const loaded = containerRepository.update(nextCont.id, {
        export_stage: 'export_on_vessel',
        stage: 0,
        warehouse_id: null,
        ship_id: ship.name,
        location: 'On ship'
      }, db);

      warehouseRepository.recomputeAllUtilizations(db);

      const remaining = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage IN ('export_in_yard', 'export_at_dock')").get(ship.name).cnt;
      const nextPhase = remaining === 0 ? 'ready_to_depart' : 'loading';
      shipRepository.update(ship.name, { export_phase: nextPhase }, db);
      loadDone = remaining === 0;

      logAudit(db, actor, 'EXPORT_CONTAINER_LOADED', loaded.id, `Truck ${vehicle.id} -> Crane ${crane.id} -> ${ship.name} (slot ${onboardBefore})`);

      eventPayload = {
        containerId: loaded.id,
        vesselId: ship.name,
        berthId: ship.berth_id,
        truckId: vehicle.id,
        craneId: crane.id,
        slotIndex: onboardBefore,
        remaining
      };

      return {
        container: loaded,
        ship: shipRepository.findByName(ship.name, db),
        stepText: `Truck ${vehicle.id} -> Crane ${crane.id} -> ${ship.name}`,
        remaining
      };
    });

    const result = execute();
    publish({ type: 'EXPORT_CONTAINER_LOADED', ...eventPayload });
    if (loadDone) {
      this.stopAutoTimer(result.ship.name);
      publish({ type: 'EXPORT_LOAD_DONE', entity: 'ship', id: result.ship.name });
    }
    return result;
  },

  stopAutoTimer(vesselName) {
    const t = autoTimers.get(vesselName);
    if (t) {
      clearInterval(t);
      autoTimers.delete(vesselName);
    }
  },

  startAutoLoad(vessel_id, actor = null) {
    const startRes = this.startLoading(vessel_id, actor);
    const vesselName = startRes.ship.name;
    this.stopAutoTimer(vesselName);

    const timer = setInterval(() => {
      try {
        const res = this.stepLoad(vesselName, actor);
        if (res.remaining === 0) {
          this.stopAutoTimer(vesselName);
        }
      } catch (e) {
        this.stopAutoTimer(vesselName);
      }
    }, 1500);
    autoTimers.set(vesselName, timer);
    return { ...startRes, autoLoading: true };
  },

  cancelLoading(vessel_id, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const ship = shipRepository.findById(vessel_id, db);
      if (!ship) {
        const err = new Error(`Vessel not found: ${vessel_id}`);
        err.status = 404;
        throw err;
      }
      this.stopAutoTimer(ship.name);

      const unloaded = db.prepare("SELECT id FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage != 'export_on_vessel' AND export_stage != 'exported'").all(ship.name);
      for (const c of unloaded) {
        containerRepository.update(c.id, {
          booked_vessel_id: null,
          ship_id: null,
          export_stage: 'export_in_yard'
        }, db);
      }

      const onboardCount = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage = 'export_on_vessel'").get(ship.name).cnt;
      const nextPhase = onboardCount > 0 ? 'ready_to_depart' : 'discharged';
      shipRepository.update(ship.name, { export_phase: nextPhase }, db);
      warehouseRepository.recomputeAllUtilizations(db);

      logAudit(db, actor, 'EXPORT_LOAD_CANCELLED', ship.name, `Cancelled export loading; returned ${unloaded.length} container(s) to yard`);
      return { ship: shipRepository.findByName(ship.name, db), returnedCount: unloaded.length };
    });

    const result = execute();
    publish({ type: 'EXPORT_LOAD_CANCELLED', entity: 'ship', id: result.ship.name });
    return result;
  }
};
