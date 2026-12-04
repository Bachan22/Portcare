import { getDatabase } from '../db/database.js';
import { publish } from '../events.js';

export const driverTripService = {
  getTripsByDriver(driverName) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM driver_trips WHERE driver_name = ? COLLATE NOCASE ORDER BY assigned_at DESC').all(driverName);
  },

  getAllTrips() {
    const db = getDatabase();
    return db.prepare('SELECT * FROM driver_trips ORDER BY assigned_at DESC').all();
  },

  getTripById(id) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM driver_trips WHERE id = ?').get(id);
  },

  createTrip({ driverName, vehicleId, containerId, pickupLocation, dropoffLocation }) {
    const db = getDatabase();
    const count = db.prepare('SELECT COUNT(*) as cnt FROM driver_trips').get().cnt;
    const id = `TRP-${String(count + 1).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    const driver = db.prepare('SELECT id FROM drivers WHERE name = ? COLLATE NOCASE').get(driverName);
    const driverId = driver ? driver.id : 1;

    db.prepare(`
      INSERT INTO driver_trips (id, driver_id, driver_name, vehicle_id, container_id, pickup_location, dropoff_location, status, assigned_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Assigned', ?)
    `).run(id, driverId, driverName, vehicleId, containerId, pickupLocation, dropoffLocation, nowIso);

    publish({
      type: 'DRIVER_TRIP_ASSIGNED',
      tripId: id,
      driverName,
      vehicleId,
      containerId,
      status: 'Assigned',
      timestamp: nowIso
    });

    return this.getTripById(id);
  },

  updateTripStatus(tripId, newStatus, proofNote = null, driverName = null) {
    const db = getDatabase();
    const trip = this.getTripById(tripId);
    if (!trip) {
      const err = new Error(`Trip not found: ${tripId}`);
      err.status = 404;
      throw err;
    }

    if (driverName && trip.driver_name.toLowerCase() !== driverName.toLowerCase()) {
      const err = new Error('Unauthorized: You can only update your own assigned trips');
      err.status = 403;
      throw err;
    }

    const nowIso = new Date().toISOString();
    const updates = { status: newStatus };
    if (newStatus === 'Accepted' || newStatus === 'Pickup Started') {
      if (!trip.started_at) updates.started_at = nowIso;
    }
    if (newStatus === 'Delivered') {
      updates.completed_at = nowIso;
      if (proofNote) updates.proof_note = proofNote;

      // Update driver trips count
      db.prepare('UPDATE drivers SET trips = trips + 1, duty = "Available" WHERE name = ? COLLATE NOCASE').run(trip.driver_name);
      // Update vehicle to Idle
      db.prepare('UPDATE vehicles SET status = "Idle" WHERE id = ?').run(trip.vehicle_id);
    } else if (newStatus === 'In Transit') {
      db.prepare('UPDATE vehicles SET status = "Moving" WHERE id = ?').run(trip.vehicle_id);
      db.prepare('UPDATE drivers SET duty = "On trip" WHERE name = ? COLLATE NOCASE').run(trip.driver_name);
    }

    const setClause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE driver_trips SET ${setClause} WHERE id = @id`).run({ ...updates, id: tripId });

    publish({
      type: 'DRIVER_TRIP_STATUS_UPDATED',
      tripId,
      driverName: trip.driver_name,
      status: newStatus,
      timestamp: nowIso
    });

    return this.getTripById(tripId);
  }
};
