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
      route: req.body.route || req.body.dr,
      departs_at: req.body.departs_at || req.body.dt || '16:00',
      container_count: req.body.container_count || req.body.dn2 || 10
    });
    res.status(201).json({ message: 'Dispatch planned', dispatch: created });
  } catch (err) {
    next(err);
  }
});

router.post('/dispatches/:id/depart', (req, res, next) => {
  try {
    const updated = dispatchService.departDispatch(req.params.id);
    res.json({ message: `${updated.id} departed`, dispatch: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
