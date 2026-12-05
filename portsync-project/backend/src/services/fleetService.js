import { getDatabase } from '../db/database.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { maintenanceRepository } from '../repositories/maintenanceRepository.js';
import { publish } from '../events.js';

export const fleetService = {
  // Vehicles
  getAllVehicles() {
    return vehicleRepository.findAll();
  },

  addVehicle({ fuel_pct = 100, health_pct = 100 }) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const vehicles = vehicleRepository.findAll(db);
      const maxNum = vehicles.reduce((max, v) => {
        const num = parseInt(v.id.replace('TRK-', ''), 10);
        return isNaN(num) ? max : Math.max(max, num);
      }, 100);
      const nextId = `TRK-${maxNum + 1}`;
      const f = Math.min(100, Math.max(0, parseInt(fuel_pct, 10) || 0));
      const h = Math.min(100, Math.max(0, parseInt(health_pct, 10) || 0));
      const dist = parseFloat((1 + Math.random() * 3).toFixed(1));

      return vehicleRepository.create({
        id: nextId,
        fuel_pct: f,
        health_pct: h,
        status: 'Idle',
        distance_km: dist,
        fuel_used_l: 0
      }, db);
    });

    const created = execute();
    publish({ type: 'VEHICLE_ADDED', entity: 'vehicle', id: created.id });
    return created;
  },

  refuelVehicle(id) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const vehicle = vehicleRepository.findById(id, db);
      if (!vehicle) {
        const err = new Error(`Vehicle not found: ${id}`);
        err.status = 404;
        throw err;
      }
      return vehicleRepository.update(id, { fuel_pct: 100 }, db);
    });

    const updated = execute();
    publish({ type: 'VEHICLE_REFUELED', entity: 'vehicle', id: updated.id });
    return updated;
  },

  toggleVehicleService(id, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const vehicle = vehicleRepository.findById(id, db);
      if (!vehicle) {
        const err = new Error(`Vehicle not found: ${id}`);
        err.status = 404;
        throw err;
      }
      const nextStatus = vehicle.status === 'Maintenance' ? 'Idle' : 'Maintenance';
      const updated = vehicleRepository.update(id, { status: nextStatus }, db);
      const now = new Date().toISOString();
      if (nextStatus === 'Maintenance') {
        const openTicket = db.prepare('SELECT id FROM maintenance WHERE asset_id = ? AND done = 0').get(id);
        if (!openTicket) {
          maintenanceRepository.create({ asset_id: id, task: 'Scheduled service & inspection', scheduled_for: 'Immediate', done: 0 }, db);
        }
      } else {
        db.prepare('UPDATE maintenance SET done = 1 WHERE asset_id = ? AND done = 0').run(id);
      }
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'VEHICLE_SERVICE', ?, ?, '127.0.0.1', ?)
      `).run(actor?.id || null, actor?.username || 'operator', actor?.role || 'fleet_manager', id, `Status changed to ${nextStatus}`, now);
      return updated;
    });

    const updated = execute();
    publish({ type: 'VEHICLE_UPDATED', entity: 'vehicle', id: updated.id });
    return updated;
  },

  // Cranes
  getAllCranes() {
    return craneRepository.findAll();
  },

  toggleCraneService(id, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const crane = craneRepository.findById(id, db);
      if (!crane) {
        const err = new Error(`Crane not found: ${id}`);
        err.status = 404;
        throw err;
      }
      const nextStatus = crane.status === 'Maintenance' ? 'Idle' : 'Maintenance';
      const updated = craneRepository.update(id, { status: nextStatus }, db);
      const now = new Date().toISOString();
      if (nextStatus === 'Maintenance') {
        const openTicket = db.prepare('SELECT id FROM maintenance WHERE asset_id = ? AND done = 0').get(id);
        if (!openTicket) {
          maintenanceRepository.create({ asset_id: id, task: 'Crane service & hoist inspection', scheduled_for: 'Immediate', done: 0 }, db);
        }
      } else {
        db.prepare('UPDATE maintenance SET done = 1 WHERE asset_id = ? AND done = 0').run(id);
      }
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'CRANE_SERVICE', ?, ?, '127.0.0.1', ?)
      `).run(actor?.id || null, actor?.username || 'operator', actor?.role || 'maintenance_engineer', id, `Status changed to ${nextStatus}`, now);
      return updated;
    });

    const updated = execute();
    publish({ type: 'CRANE_UPDATED', entity: 'crane', id: updated.id });
    return updated;
  },

  reportCraneBreakdown(id, reason = 'Mechanical fault reported', actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const crane = craneRepository.findById(id, db);
      if (!crane) {
        const err = new Error(`Crane not found: ${id}`);
        err.status = 404;
        throw err;
      }
      const now = new Date().toISOString();
      const newHealth = Math.max(40, (crane.health || 90) - 25);
      const updated = craneRepository.update(id, { status: 'Maintenance', health: newHealth }, db);
      db.prepare("UPDATE crane_tasks SET status = 'Breakdown', notes = ? WHERE crane_id = ? AND status IN ('Pending', 'In Progress', 'Paused')").run(reason, id);
      const ticket = maintenanceRepository.create({
        asset_id: id,
        task: `Breakdown: ${reason}`,
        scheduled_for: 'Immediate',
        done: 0
      }, db);
      db.prepare('INSERT INTO alerts (level, message, created_at, dismissed) VALUES (?, ?, ?, 0)').run(
        'bd',
        `Crane ${id} breakdown reported: ${reason}`,
        now
      );
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'CRANE_BREAKDOWN', ?, ?, '127.0.0.1', ?)
      `).run(actor?.id || null, actor?.username || 'operator', actor?.role || 'crane_operator', id, reason, now);
      return { crane: updated, ticket };
    });

    const result = execute();
    publish({ type: 'CRANE_BREAKDOWN', entity: 'crane', id });
    return result;
  },

  reportVehicleBreakdown(id, reason = 'Vehicle issue reported', actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const vehicle = vehicleRepository.findById(id, db);
      if (!vehicle) {
        const err = new Error(`Vehicle not found: ${id}`);
        err.status = 404;
        throw err;
      }
      const now = new Date().toISOString();
      const updated = vehicleRepository.update(id, { status: 'Maintenance' }, db);
      const ticket = maintenanceRepository.create({
        asset_id: id,
        task: `Breakdown: ${reason}`,
        scheduled_for: 'Immediate',
        done: 0
      }, db);
      db.prepare('INSERT INTO alerts (level, message, created_at, dismissed) VALUES (?, ?, ?, 0)').run(
        'bd',
        `Truck ${id} breakdown reported: ${reason}`,
        now
      );
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, 'VEHICLE_BREAKDOWN', ?, ?, '127.0.0.1', ?)
      `).run(actor?.id || null, actor?.username || 'driver', actor?.role || 'truck_driver', id, reason, now);
      return { vehicle: updated, ticket };
    });

    const result = execute();
    publish({ type: 'VEHICLE_BREAKDOWN', entity: 'vehicle', id });
    return result;
  },

  // Drivers
  getAllDrivers() {
    return driverRepository.findAll();
  },

  addDriver({ name, skill = 0.8 }) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      if (!name || !name.trim()) {
        const err = new Error('Enter the driver name');
        err.status = 400;
        throw err;
      }
      const existing = driverRepository.findByName(name.trim(), db);
      if (existing) {
        const err = new Error(`Driver "${name}" already exists`);
        err.status = 409;
        throw err;
      }
      return driverRepository.create({
        name: name.trim(),
        duty: 'Available',
        hours_today: 0,
        trips: 0,
        skill: parseFloat(skill) || 0.8
      }, db);
    });

    const created = execute();
    publish({ type: 'DRIVER_ADDED', entity: 'driver', id: created.name });
    return created;
  },

  toggleDriverDuty(name) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const driver = driverRepository.findById(name, db);
      if (!driver) {
        const err = new Error(`Driver not found: ${name}`);
        err.status = 404;
        throw err;
      }
      if (driver.duty === 'On trip') {
        const err = new Error(`Driver ${driver.name} is currently on a trip and cannot be toggled.`);
        err.status = 409;
        throw err;
      }
      const nextDuty = driver.duty === 'Available' ? 'Off duty' : 'Available';
      return driverRepository.update(driver.id, { duty: nextDuty }, db);
    });

    const updated = execute();
    publish({ type: 'DRIVER_UPDATED', entity: 'driver', id: updated.name });
    return updated;
  },

  // Maintenance
  getMaintenance() {
    const db = getDatabase();
    // Ensure every crane/vehicle currently in Maintenance has an open ticket
    const maintCranes = db.prepare("SELECT id FROM cranes WHERE status = 'Maintenance'").all();
    const maintVehicles = db.prepare("SELECT id FROM vehicles WHERE status = 'Maintenance'").all();
    for (const c of maintCranes) {
      const hasTicket = db.prepare('SELECT id FROM maintenance WHERE asset_id = ? AND done = 0').get(c.id);
      if (!hasTicket) {
        maintenanceRepository.create({ asset_id: c.id, task: 'Crane maintenance inspection', scheduled_for: 'Immediate', done: 0 }, db);
      }
    }
    for (const v of maintVehicles) {
      const hasTicket = db.prepare('SELECT id FROM maintenance WHERE asset_id = ? AND done = 0').get(v.id);
      if (!hasTicket) {
        maintenanceRepository.create({ asset_id: v.id, task: 'Vehicle maintenance inspection', scheduled_for: 'Immediate', done: 0 }, db);
      }
    }
    return maintenanceRepository.findAll(db);
  },

  scheduleMaintenance({ asset_id, task, scheduled_for }) {
    if (!task || !scheduled_for) {
      const err = new Error('Enter the task and scheduled time');
      err.status = 400;
      throw err;
    }
    const db = getDatabase();
    const created = maintenanceRepository.create({ asset_id, task, scheduled_for, done: 0 }, db);
    publish({ type: 'MAINTENANCE_SCHEDULED', entity: 'maintenance', id: created.id });
    return created;
  },

  completeMaintenance(id, actor = null) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const ticket = maintenanceRepository.findById(id, db);
      maintenanceRepository.markDone(id, db);
      if (ticket && ticket.asset_id) {
        const assetId = ticket.asset_id;
        const stillOpen = db.prepare('SELECT id FROM maintenance WHERE asset_id = ? AND done = 0').get(assetId);
        if (!stillOpen) {
          if (assetId.startsWith('QC-')) {
            const crane = craneRepository.findById(assetId, db);
            if (crane && crane.status === 'Maintenance') {
              craneRepository.update(assetId, { status: 'Idle', health: Math.max(crane.health || 80, 90) }, db);
            }
          } else if (assetId.startsWith('TRK-')) {
            const veh = vehicleRepository.findById(assetId, db);
            if (veh && veh.status === 'Maintenance') {
              vehicleRepository.update(assetId, { status: 'Idle', health_pct: Math.max(veh.health_pct || 80, 90) }, db);
            }
          }
        }
        db.prepare(`
          INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
          VALUES (?, ?, ?, 'MAINTENANCE_RESOLVED', ?, ?, '127.0.0.1', ?)
        `).run(actor?.id || null, actor?.username || 'engineer', actor?.role || 'maintenance_engineer', assetId, `Resolved ticket #${id}: ${ticket.task}`, new Date().toISOString());
      }
      return ticket;
    });
    const ticket = execute();
    publish({ type: 'MAINTENANCE_DONE', entity: 'maintenance', id, asset_id: ticket?.asset_id });
    return { success: true, ticket };
  }
};
