import { getDatabase } from '../db/database.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { alertRepository } from '../repositories/alertRepository.js';
import { allocationRepository } from '../repositories/allocationRepository.js';
import { generateContainers } from '../db/seed.js';
import { publish } from '../events.js';

export const shipService = {
  getAll() {
    return shipRepository.findAll();
  },

  getById(id) {
    return shipRepository.findById(id);
  },

  registerShip({ name, priority = 'Medium', cargo_type = 'General', container_count = 6, eta_min = 15 }) {
    const db = getDatabase();

    const execute = db.transaction(() => {
      const existing = shipRepository.findByName(name, db);
      if (existing) {
        const err = new Error(`A ship with name "${name}" already exists`);
        err.status = 409;
        throw err;
      }

      if (container_count < 1 || container_count > 40) {
        const err = new Error('Containers must be between 1 and 40');
        err.status = 400;
        throw err;
      }

      const allShips = shipRepository.findAll(db);
      const shipId = `SHP-${allShips.length + 1}`;
      const now = new Date().toISOString();

      const newShip = shipRepository.create({
        id: shipId,
        name,
        priority,
        cargo_type,
        eta_min: parseInt(eta_min, 10) || 0,
        status: 'Approaching',
        berth_id: null,
        arrived_at: null,
        docked_at: null,
        departed_at: null
      }, db);

      // Generate containers
      const containers = generateContainers(name, container_count, cargo_type, priority, 0, 'On ship');
      containerRepository.createMany(containers, db);

      // Add alert
      alertRepository.create({
        level: 'wa',
        message: `${name} registered with ${container_count} containers. Waiting for allocation.`,
        created_at: now,
        dismissed: 0
      }, db);

      return newShip;
    });

    const created = execute();
    publish({ type: 'SHIP_REGISTERED', entity: 'ship', id: created.name });
    return created;
  },

  markArrived(shipId) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const ship = shipRepository.findById(shipId, db);
      if (!ship) {
        const err = new Error(`Ship not found: ${shipId}`);
        err.status = 404;
        throw err;
      }
      const updated = shipRepository.update(ship.name, {
        status: 'Waiting approval',
        eta_min: 0,
        arrived_at: new Date().toISOString()
      }, db);
      return updated;
    });

    const updated = execute();
    publish({ type: 'SHIP_ARRIVED', entity: 'ship', id: updated.name });
    return updated;
  },

  departShip(shipId, actor = null, confirm = true) {
    const db = getDatabase();

    const execute = db.transaction(() => {
      const ship = shipRepository.findById(shipId, db);
      if (!ship) {
        const err = new Error(`Ship not found: ${shipId}`);
        err.status = 404;
        throw err;
      }
      if (ship.status !== 'Docked') {
        const err = new Error(`Ship ${ship.name} is not docked (current status: ${ship.status}).`);
        err.status = 400;
        throw err;
      }

      // Check export loading state
      const pendingExport = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage IN ('export_in_yard', 'export_at_dock')").get(ship.name).cnt;
      if (pendingExport > 0) {
        const err = new Error(`Finish or cancel export loading (${pendingExport} container(s) still queued) before departing.`);
        err.status = 400;
        throw err;
      }

      const onboardExport = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage = 'export_on_vessel'").get(ship.name).cnt;
      if (onboardExport === 0 && !confirm) {
        return { needsConfirm: true, message: 'This ship will leave empty' };
      }

      const now = new Date().toISOString();
      const prevBerth = ship.berth_id;

      // Release berth
      if (prevBerth) {
        berthRepository.update(prevBerth, { status: 'Vacant', ship_id: null }, db);
      }

      // Find active allocation and release resources
      const alloc = allocationRepository.findByShip(ship.name, db);
      if (alloc) {
        if (alloc.crane_id) {
          craneRepository.update(alloc.crane_id, { status: 'Idle' }, db);
        }
        if (alloc.vehicle_id) {
          vehicleRepository.update(alloc.vehicle_id, { status: 'Idle' }, db);
        }
        if (alloc.driver_id) {
          const driver = driverRepository.findById(alloc.driver_id, db);
          if (driver && driver.duty === 'On trip') {
            driverRepository.update(driver.id, { duty: 'Available' }, db);
          }
        }
        allocationRepository.releaseByShip(ship.name, db);
      }

      // Dismiss any active alerts mentioning this departed vessel
      db.prepare('UPDATE alerts SET dismissed = 1 WHERE dismissed = 0 AND message LIKE ?').run(`%${ship.name}%`);

      // Clear any remaining onboard IMPORT containers (stage 0) into Yard flow (never touch export containers)
      db.prepare("UPDATE containers SET stage = 2, location = 'Yard' WHERE ship_id = ? AND direction != 'export' AND stage = 0").run(ship.name);

      // Mark onboard EXPORT containers as exported
      if (onboardExport > 0) {
        db.prepare("UPDATE containers SET export_stage = 'exported', location = 'Exported' WHERE booked_vessel_id = ? AND direction = 'export' AND export_stage = 'export_on_vessel'").run(ship.name);
      }

      // Mark ship departed
      const departed = shipRepository.update(ship.name, {
        status: 'Departed',
        berth_id: null,
        export_phase: 'none',
        departed_at: now
      }, db);

      // Record audit log entry
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'SHIP_DEPART', ?, ?, '127.0.0.1', ?)
      `).run(
        actor?.id || null,
        actor?.username || 'operator',
        actor?.role || 'admin',
        departed.name,
        `Vessel ${departed.name} departed from berth ${prevBerth || 'N/A'} (${onboardExport} export container(s) onboard); berth and allocated resources released`,
        now
      );

      return departed;
    });

    const result = execute();
    if (result && result.needsConfirm) return result;
    publish({ type: 'SHIP_DEPARTED', entity: 'ship', id: result.name });
    return result;
  },

  recycleShip(shipName, actor = null) {
    const db = getDatabase();
    const cargos = ['General', 'Reefer', 'Hazmat', 'Bulk'];
    const prios = ['High', 'Medium', 'Low'];
    const execute = db.transaction(() => {
      const ship = shipRepository.findById(shipName, db);
      if (!ship || ship.status !== 'Departed') return null;

      const etaMin = 5 + Math.floor(Math.random() * 16);
      const cargoType = cargos[Math.floor(Math.random() * cargos.length)];
      const priority = prios[Math.floor(Math.random() * prios.length)];
      const containerCount = 4 + Math.floor(Math.random() * 5);

      // Clear previous voyage import containers that aren't delivered/in-transit (leave exported history intact)
      db.prepare("DELETE FROM containers WHERE ship_id = ? AND direction != 'export' AND stage < 3").run(ship.name);

      const updated = shipRepository.update(ship.name, {
        status: 'Approaching',
        priority,
        cargo_type: cargoType,
        eta_min: etaMin,
        berth_id: null,
        export_phase: 'none',
        arrived_at: null,
        docked_at: null,
        departed_at: null
      }, db);

      const containers = generateContainers(ship.name, containerCount, cargoType, priority, 0, 'On ship');
      for (const c of containers) {
        containerRepository.create(c, db);
      }

      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'SHIP_RECYCLED', ?, ?, '127.0.0.1', ?)
      `).run(
        actor?.id || null,
        actor?.username || 'autopilot',
        actor?.role || 'system',
        ship.name,
        `Recycled ${ship.name} to Approaching (${containerCount} ${cargoType} containers, ETA ${etaMin}m)`,
        new Date().toISOString()
      );

      return updated;
    });

    const recycled = execute();
    if (recycled) {
      publish({ type: 'SHIP_RECYCLED', entity: 'ship', id: recycled.name });
    }
    return recycled;
  },

  generateSampleArrivals(count = 3, actor = null) {
    const db = getDatabase();
    const fleet = ['MV Kaveri', 'MV Narmada', 'MV Godavari', 'MV Tapti', 'MV Sutlej', 'MV Mahanadi', 'MV Krishna', 'MV Persistent'];
    const cargos = ['General', 'Reefer', 'Hazmat', 'Bulk'];
    const prios = ['High', 'Medium', 'Low'];
    const targetCount = Math.max(1, Math.min(8, parseInt(count, 10) || 3));
    const generated = [];

    // 1. Recycle departed ships first
    const departed = shipRepository.findAll(db).filter(s => s.status === 'Departed');
    for (const d of departed) {
      if (generated.length >= targetCount) break;
      const rec = this.recycleShip(d.name, actor);
      if (rec) generated.push(rec);
    }

    // 2. Register missing named fleet ships
    const existingNames = new Set(shipRepository.findAll(db).map(s => s.name));
    for (const name of fleet) {
      if (generated.length >= targetCount) break;
      if (!existingNames.has(name)) {
        const cargoType = cargos[generated.length % cargos.length];
        const priority = prios[generated.length % prios.length];
        const created = this.registerShip({
          name,
          priority,
          cargo_type: cargoType,
          container_count: 4 + (generated.length % 4),
          eta_min: 6 + generated.length * 4
        });
        generated.push(created);
        existingNames.add(name);
      }
    }

    // 3. If all named ships are already active, generate numbered arrivals
    let seq = 1;
    while (generated.length < targetCount) {
      const name = `MV Horizon ${seq++}`;
      if (!existingNames.has(name)) {
        const created = this.registerShip({
          name,
          priority: prios[generated.length % prios.length],
          cargo_type: cargos[generated.length % cargos.length],
          container_count: 5,
          eta_min: 8 + generated.length * 3
        });
        generated.push(created);
        existingNames.add(name);
      }
    }

    return generated;
  },

  removeShip(shipId) {
    const db = getDatabase();

    const execute = db.transaction(() => {
      const ship = shipRepository.findById(shipId, db);
      if (!ship) {
        const err = new Error(`Ship not found: ${shipId}`);
        err.status = 404;
        throw err;
      }
      if (ship.status === 'Docked') {
        const err = new Error(`Cannot remove docked ship ${ship.name}. Depart it first.`);
        err.status = 400;
        throw err;
      }

      containerRepository.deleteByShip(ship.name, db);
      shipRepository.delete(ship.name, db);
      return ship.name;
    });

    const shipName = execute();
    publish({ type: 'SHIP_REMOVED', entity: 'ship', id: shipName });
    return { success: true, ship: shipName };
  }
};
