import express from 'express';
import { dispatchService } from '../services/dispatchService.js';

const router = express.Router();

router.get('/dispatches', (req, res, next) => {
  try {
    const list = dispatchService.getAll();
    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.post('/dispatches', (req, res, next) => {
  try {
    const created = dispatchService.addDispatch({
      route: req.body.route || req.body.dr || req.body.destination || 'Rail to Delhi ICD',
      departs_at: req.body.departs_at || req.body.dt || req.body.departure_time || '16:00',
      container_ids: req.body.container_ids || req.body.containers || []
    });
    res.status(201).json({ message: 'Dispatch planned', dispatch: created });
  } catch (err) {
    next(err);
  }
});

const handleDepart = (req, res, next) => {
  try {
    const updated = dispatchService.departDispatch(req.params.id);
    res.json({ message: `${updated.id} departed`, dispatch: updated });
  } catch (err) {
    next(err);
  }
};

const handleAdvance = (req, res, next) => {
  try {
    const targetStatus = req.body && req.body.status ? req.body.status : null;
    const updated = dispatchService.advanceDispatch(req.params.id, targetStatus, req.user);
    res.json({ message: `${updated.id} is now ${updated.status}`, dispatch: updated });
  } catch (err) {
    next(err);
  }
};

router.post('/dispatches/:id/depart', handleDepart);
router.post('/dispatch/:id/depart', handleDepart);
router.post('/dispatches/:id/advance', handleAdvance);
router.post('/dispatch/:id/advance', handleAdvance);

export default router;
