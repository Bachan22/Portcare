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

  toggleVehicleService(id) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const vehicle = vehicleRepository.findById(id, db);
      if (!vehicle) {
        const err = new Error(`Vehicle not found: ${id}`);
        err.status = 404;
        throw err;
      }
      const nextStatus = vehicle.status === 'Maintenance' ? 'Idle' : 'Maintenance';
      return vehicleRepository.update(id, { status: nextStatus }, db);
    });

    const updated = execute();
    publish({ type: 'VEHICLE_UPDATED', entity: 'vehicle', id: updated.id });
    return updated;
  },

  // Cranes
  getAllCranes() {
    return craneRepository.findAll();
  },

  toggleCraneService(id) {
    const db = getDatabase();
    const execute = db.transaction(() => {
      const crane = craneRepository.findById(id, db);
      if (!crane) {
        const err = new Error(`Crane not found: ${id}`);
        err.status = 404;
        throw err;
      }
      const nextStatus = crane.status === 'Maintenance' ? 'Idle' : 'Maintenance';
      return craneRepository.update(id, { status: nextStatus }, db);
    });

    const updated = execute();
    publish({ type: 'CRANE_UPDATED', entity: 'crane', id: updated.id });
    return updated;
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
    return maintenanceRepository.findAll();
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

  completeMaintenance(id) {
    const db = getDatabase();
    maintenanceRepository.markDone(id, db);
    publish({ type: 'MAINTENANCE_DONE', entity: 'maintenance', id });
    return { success: true };
  }
};
