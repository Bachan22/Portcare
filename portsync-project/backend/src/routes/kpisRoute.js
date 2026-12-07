import express from 'express';
import { kpiService } from '../services/kpiService.js';
import { getDatabase } from '../db/database.js';

const router = express.Router();
const SERVER_STARTED_AT = new Date().toISOString();

router.get('/kpis', (req, res, next) => {
  try {
    const kpis = kpiService.computeKpis();
    res.json(kpis);
  } catch (err) {
    next(err);
  }
});

router.get('/impact', (req, res, next) => {
  try {
    res.json(kpiService.getImpact());
  } catch (err) {
    next(err);
  }
});

router.get('/actions', (req, res, next) => {
  try {
    res.json(kpiService.getActions());
  } catch (err) {
    next(err);
  }
});

router.get('/health', (req, res, next) => {
  try {
    const db = getDatabase();
    const row = db.prepare('SELECT 1 as ok').get();
    res.json({
      status: 'OK',
      db: row && row.ok === 1 ? 'connected' : 'error',
      startedAt: SERVER_STARTED_AT,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    next(err);
  }
});

export default router;
