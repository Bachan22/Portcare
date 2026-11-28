import express from 'express';
import { forecastService } from '../services/forecastService.js';
import { telemetryAdapter } from '../adapters/telemetryAdapter.js';
import { autopilotService } from '../services/autopilotService.js';

const router = express.Router();

router.get('/forecast', (req, res, next) => {
  try {
    res.json(forecastService.getForecast());
  } catch (err) {
    next(err);
  }
});

router.get('/telemetry', (req, res, next) => {
  try {
    res.json(telemetryAdapter.getStatus());
  } catch (err) {
    next(err);
  }
});

router.post('/telemetry/toggle', (req, res, next) => {
  try {
    if (telemetryAdapter.timer) {
      telemetryAdapter.stop();
    } else {
      telemetryAdapter.start();
    }
    res.json(telemetryAdapter.getStatus());
  } catch (err) {
    next(err);
  }
});

router.get('/demo/status', (req, res, next) => {
  try {
    res.json(autopilotService.getStatus());
  } catch (err) {
    next(err);
  }
});

router.post('/demo/start', (req, res, next) => {
  try {
    const speed = req.body.speed === 3 ? 3 : 1;
    res.json(autopilotService.start(speed));
  } catch (err) {
    next(err);
  }
});

router.post('/demo/stop', (req, res, next) => {
  try {
    res.json(autopilotService.stop());
  } catch (err) {
    next(err);
  }
});

export default router;
