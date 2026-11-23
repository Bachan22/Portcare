import express from 'express';
import { alertRepository } from '../repositories/alertRepository.js';
import { publish } from '../events.js';

const router = express.Router();

router.get('/alerts', (req, res, next) => {
  try {
    const alerts = alertRepository.findAll();
    res.json(alerts);
  } catch (err) {
    next(err);
  }
});

router.delete('/alerts/:id', (req, res, next) => {
  try {
    alertRepository.dismiss(req.params.id);
    publish({ type: 'ALERT_DISMISSED', entity: 'alert', id: req.params.id });
    res.json({ message: 'Alert dismissed', success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
