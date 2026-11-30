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
    const updated = fleetService.toggleCraneService(req.params.id);
    res.json({ message: `${updated.id} is now ${updated.status}`, crane: updated });
  } catch (err) {
    next(err);
  }
};

router.post('/cranes/:id/toggle', handleToggleCrane);
router.post('/cranes/:id/toggle-service', handleToggleCrane);

export default router;
