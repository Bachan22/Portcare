import express from 'express';
import { exportService } from '../services/exportService.js';

const router = express.Router();

router.get('/export/overview', (req, res, next) => {
  try {
    res.json(exportService.getOverview());
  } catch (err) {
    next(err);
  }
});

router.post('/export/containers', (req, res, next) => {
  try {
    const result = exportService.createExportContainers(req.body || {}, req.user);
    res.status(201).json({
      message: `Created ${result.containers.length} export container(s) in ${result.block.name}`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

router.post('/export/sample', (req, res, next) => {
  try {
    const count = req.body && req.body.count !== undefined ? Number(req.body.count) : 4;
    const result = exportService.generateSampleExportCargo(count, req.user);
    res.status(201).json({
      message: `Generated ${result.containers.length} sample export container(s)`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

router.post('/export/book', (req, res, next) => {
  try {
    const result = exportService.bookContainers(req.body || {}, req.user);
    res.json({
      message: `Booked ${result.booked.length} export container(s) on ${result.ship.name}`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

router.post('/export/load/start', (req, res, next) => {
  try {
    const result = exportService.startLoading(req.body?.vessel_id, req.user);
    res.json({
      message: `Started loading ${result.ship.name} (${result.queue.length} in queue)`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

router.post('/export/load/step', (req, res, next) => {
  try {
    const result = exportService.stepLoad(req.body?.vessel_id, req.user);
    res.json({
      message: `Loaded ${result.container.id}: ${result.stepText}`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

router.post('/export/load/auto', (req, res, next) => {
  try {
    const result = exportService.startAutoLoad(req.body?.vessel_id, req.user);
    res.json({
      message: `Auto-loading started for ${result.ship.name}`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

router.post('/export/cancel', (req, res, next) => {
  try {
    const result = exportService.cancelLoading(req.body?.vessel_id, req.user);
    res.json({
      message: `Export loading cancelled for ${result.ship.name}`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

export default router;
