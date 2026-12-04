import express from 'express';
import { fleetService } from '../services/fleetService.js';

const router = express.Router();

router.get('/drivers', (req, res, next) => {
  try {
    const drivers = fleetService.getAllDrivers();
    res.json(drivers);
  } catch (err) {
    next(err);
  }
});

router.post('/drivers', (req, res, next) => {
  try {
    const name = req.body.name || req.body.n;
    const created = fleetService.addDriver({ name });
    res.status(201).json({ message: `${created.name} added`, driver: created });
  } catch (err) {
    next(err);
  }
});

const handleToggleDuty = (req, res, next) => {
  try {
    const updated = fleetService.toggleDriverDuty(req.params.id);
    res.json({ message: `${updated.name} is now ${updated.duty}`, driver: updated });
  } catch (err) {
    next(err);
  }
};

router.post('/drivers/:id/toggle', handleToggleDuty);
router.post('/drivers/:id/toggle-duty', handleToggleDuty);

export default router;
