import express from 'express';
import { fleetService } from '../services/fleetService.js';

const router = express.Router();

router.get('/cranes', (req, res, next) => {
  try {
    const cranes = fleetService.getAllCranes();
    res.json(cranes);
  } catch (err) {
    next(err);
  }
});

const handleToggleCrane = (req, res, next) => {
  try {
    const updated = fleetService.toggleCraneService(req.params.id, req.user);
    res.json({ message: `${updated.id} is now ${updated.status}`, crane: updated });
  } catch (err) {
    next(err);
  }
};

router.post('/cranes/:id/toggle', handleToggleCrane);
router.post('/cranes/:id/toggle-service', handleToggleCrane);

router.post('/cranes/:id/breakdown', (req, res, next) => {
  try {
    const reason = (req.body && req.body.reason) ? String(req.body.reason).trim() : 'Mechanical fault reported';
    const result = fleetService.reportCraneBreakdown(req.params.id, reason, req.user);
    res.status(201).json({ message: `${result.crane.id} marked for breakdown maintenance`, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
