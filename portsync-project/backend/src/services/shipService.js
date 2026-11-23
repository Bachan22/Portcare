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

  departShip(shipId) {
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

      const now = new Date().toISOString();

      // Release berth
      if (ship.berth_id) {
        berthRepository.update(ship.berth_id, { status: 'Vacant', ship_id: null }, db);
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

      // Mark ship departed
      const departed = shipRepository.update(ship.name, {
        status: 'Departed',
        berth_id: null,
        departed_at: now
      }, db);

      return departed;
    });

    const departed = execute();
    publish({ type: 'SHIP_DEPARTED', entity: 'ship', id: departed.name });
    return departed;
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
