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

  updateTripStatus(tripId, newStatus = null, proofNote = null, driverName = null) {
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

    const stages = ['Assigned', 'Accepted', 'Pickup Started', 'Container Loaded', 'In Transit', 'Arrived', 'Delivered'];
    let targetStatus = newStatus;
    if (!targetStatus) {
      const idx = stages.indexOf(trip.status);
      targetStatus = (idx >= 0 && idx < stages.length - 1) ? stages[idx + 1] : 'Delivered';
    }

    const nowIso = new Date().toISOString();
    const updates = { status: targetStatus };
    if (targetStatus === 'Accepted' || targetStatus === 'Pickup Started') {
      if (!trip.started_at) updates.started_at = nowIso;
    }
    if (targetStatus === 'Delivered') {
      updates.completed_at = nowIso;
      if (proofNote) updates.proof_note = proofNote;

      // Update driver trips count
      db.prepare('UPDATE drivers SET trips = trips + 1, duty = "Available" WHERE name = ? COLLATE NOCASE').run(trip.driver_name);
      // Update vehicle to Idle
      db.prepare('UPDATE vehicles SET status = "Idle" WHERE id = ?').run(trip.vehicle_id);
    } else if (targetStatus === 'In Transit') {
      db.prepare('UPDATE vehicles SET status = "Moving" WHERE id = ?').run(trip.vehicle_id);
    }

    const setClause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE driver_trips SET ${setClause} WHERE id = @id`).run({ ...updates, id: tripId });

    publish({
      type: 'DRIVER_TRIP_STATUS_UPDATED',
      tripId,
      driverName: trip.driver_name,
      status: targetStatus,
      timestamp: nowIso
    });

    const updated = this.getTripById(tripId);
    return { ...updated, stage: updated.status };
  },

  reportDelay(tripId, reason = 'Road congestion delay', delayMinutes = 15, actor = null) {
    const db = getDatabase();
    const trip = this.getTripById(tripId);
    if (!trip) {
      const err = new Error(`Trip not found: ${tripId}`);
      err.status = 404;
      throw err;
    }
    const nowIso = new Date().toISOString();
    const mins = Math.max(1, parseInt(delayMinutes, 10) || 15);
    const note = `DELAY +${mins}m: ${reason}`;
    db.prepare('UPDATE driver_trips SET proof_note = ? WHERE id = ?').run(note, tripId);
    db.prepare('INSERT INTO alerts (level, message, created_at, dismissed) VALUES (?, ?, ?, 0)').run(
      'wa',
      `Trip ${tripId} (${trip.vehicle_id}) delayed +${mins}m: ${reason}`,
      nowIso
    );
    db.prepare(`
      INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
      VALUES (?, ?, ?, 'DRIVER_DELAY', ?, ?, '127.0.0.1', ?)
    `).run(actor?.id || null, actor?.username || trip.driver_name, actor?.role || 'truck_driver', tripId, note, nowIso);

    publish({ type: 'DRIVER_TRIP_DELAYED', tripId, delayMinutes: mins, reason, timestamp: nowIso });
    return { trip: this.getTripById(tripId), delayMinutes: mins, reason };
  }
};
