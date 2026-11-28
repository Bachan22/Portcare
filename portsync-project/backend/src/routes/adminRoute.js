import express from 'express';
import { reset } from '../db/reset.js';
import { publish } from '../events.js';

const router = express.Router();

const handleReset = (req, res, next) => {
  try {
    reset();
    publish({ type: 'DEMO_DATA_RESET', entity: 'all' });
    res.json({ message: 'Demo data reset', success: true });
  } catch (err) {
    next(err);
  }
};

router.post('/admin/reset', handleReset);
router.post('/reset', handleReset);

export default router;
