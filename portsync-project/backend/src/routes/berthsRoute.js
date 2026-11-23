import express from 'express';
import { berthService } from '../services/berthService.js';

const router = express.Router();

router.get('/berths', (req, res, next) => {
  try {
    const berths = berthService.getAll();
    res.json(berths);
  } catch (err) {
    next(err);
  }
});

router.patch('/berths/:id/toggle', (req, res, next) => {
  try {
    const updated = berthService.toggleBerth(req.params.id);
    res.json({ message: `Berth ${updated.id} is now ${updated.status}`, berth: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
