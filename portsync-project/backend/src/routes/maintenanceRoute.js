import express from 'express';
import { fleetService } from '../services/fleetService.js';

const router = express.Router();

router.get('/maintenance', (req, res, next) => {
  try {
    const list = fleetService.getMaintenance();
    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.post('/maintenance', (req, res, next) => {
  try {
    const created = fleetService.scheduleMaintenance({
      asset_id: req.body.asset_id || req.body.asset || req.body.ma,
      task: req.body.task || req.body.mt,
      scheduled_for: req.body.scheduled_for || req.body.when || req.body.mw
    });
    res.status(201).json({ message: 'Maintenance scheduled', maintenance: created });
  } catch (err) {
    next(err);
  }
});

const handleResolve = (req, res, next) => {
  try {
    const result = fleetService.completeMaintenance(req.params.id, req.user);
    res.json({ message: 'Maintenance ticket resolved and asset returned to Idle', ...result });
  } catch (err) {
    next(err);
  }
};

router.post('/maintenance/:id/resolve', handleResolve);
router.delete('/maintenance/:id', handleResolve);

export default router;
