import express from 'express';
import { kpiService } from '../services/kpiService.js';

const router = express.Router();

router.get('/kpis', (req, res, next) => {
  try {
    const kpis = kpiService.computeKpis();
    res.json(kpis);
  } catch (err) {
    next(err);
  }
});

export default router;
