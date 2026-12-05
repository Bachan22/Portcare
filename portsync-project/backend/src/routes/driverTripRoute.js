import express from 'express';
import { z } from 'zod';
import { driverTripService } from '../services/driverTripService.js';
import { requireRole } from '../middleware/authMiddleware.js';

const router = express.Router();

// Driver gets their assigned trips
router.get('/driver-trips', (req, res, next) => {
  try {
    const userRole = req.user?.role;
    const driverName = req.query.driver || (userRole === 'truck_driver' ? req.user?.full_name : null);
    
    if (driverName) {
      const trips = driverTripService.getTripsByDriver(driverName);
      return res.json(trips);
    }

    // Admins, Port Managers, Dispatch Managers can see all trips
    const all = driverTripService.getAllTrips();
    res.json(all);
  } catch (err) {
    next(err);
  }
});

const statusSchema = z.object({
  status: z.enum(['Assigned', 'Accepted', 'Pickup Started', 'Container Loaded', 'In Transit', 'Arrived', 'Delivered']).optional(),
  proofNote: z.string().optional()
});

router.post('/driver-trips/:id/status', (req, res, next) => {
  try {
    const { status, proofNote } = statusSchema.parse(req.body || {});
    const driverName = req.user?.role === 'truck_driver' ? req.user?.full_name : null;
    const updated = driverTripService.updateTripStatus(req.params.id, status || null, proofNote, driverName);
    res.json({ message: `Trip ${updated.id} status updated to ${updated.status}`, trip: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/driver-trips/:id/delay', (req, res, next) => {
  try {
    const reason = (req.body && req.body.reason) ? String(req.body.reason).trim() : 'Road congestion delay';
    const delayMinutes = req.body && req.body.delayMinutes !== undefined ? Number(req.body.delayMinutes) : 15;
    const result = driverTripService.reportDelay(req.params.id, reason, delayMinutes, req.user);
    res.status(201).json({ message: `Delay logged on ${result.trip.id} (+${result.delayMinutes}m)`, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/driver-trips', requireRole('admin', 'super_admin', 'dispatch_manager', 'fleet_manager'), (req, res, next) => {
  try {
    const trip = driverTripService.createTrip(req.body);
    res.status(201).json({ message: 'Driver delivery trip assigned', trip });
  } catch (err) {
    next(err);
  }
});

export default router;
