import express from 'express';
import { fleetService } from '../services/fleetService.js';

const router = express.Router();

router.get('/vehicles', (req, res, next) => {
  try {
    const vehicles = fleetService.getAllVehicles();
    res.json(vehicles);
  } catch (err) {
    next(err);
  }
});

router.post('/vehicles', (req, res, next) => {
  try {
    const created = fleetService.addVehicle({
      fuel_pct: req.body.fuel_pct !== undefined ? req.body.fuel_pct : req.body.f,
      health_pct: req.body.health_pct !== undefined ? req.body.health_pct : req.body.h
    });
    res.status(201).json({ message: `Vehicle ${created.id} added`, vehicle: created });
  } catch (err) {
    next(err);
  }
});

router.post('/vehicles/:id/refuel', (req, res, next) => {
  try {
    const updated = fleetService.refuelVehicle(req.params.id);
    res.json({ message: `${updated.id} refuelled`, vehicle: updated });
  } catch (err) {
    next(err);
  }
});

const handleToggleService = (req, res, next) => {
  try {
    const updated = fleetService.toggleVehicleService(req.params.id, req.user);
    res.json({ message: `${updated.id} is now ${updated.status}`, vehicle: updated });
  } catch (err) {
    next(err);
  }
};

router.post('/vehicles/:id/service', handleToggleService);
router.post('/vehicles/:id/toggle-service', handleToggleService);

router.post('/vehicles/:id/breakdown', (req, res, next) => {
  try {
    const reason = (req.body && req.body.reason) ? String(req.body.reason).trim() : 'Vehicle issue reported';
    const result = fleetService.reportVehicleBreakdown(req.params.id, reason, req.user);
    res.status(201).json({ message: `${result.vehicle.id} marked for breakdown maintenance`, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
