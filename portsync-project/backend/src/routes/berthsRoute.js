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

const handleToggle = (req, res, next) => {
  try {
    const id = req.params.id || req.body.id || req.body.berthId;
    const updated = berthService.toggleBerth(id);
    res.json({ message: `Berth ${updated.id} is now ${updated.status}`, berth: updated });
  } catch (err) {
    next(err);
  }
};

router.post('/berths/toggle', handleToggle);
router.post('/berths/:id/toggle', handleToggle);
router.patch('/berths/:id/toggle', handleToggle);

export default router;
