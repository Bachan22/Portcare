import express from 'express';
import { containerService } from '../services/containerService.js';

const router = express.Router();

router.get('/containers', (req, res, next) => {
  try {
    const containers = containerService.getAll();
    res.json(containers);
  } catch (err) {
    next(err);
  }
});

router.get('/containers/search', (req, res, next) => {
  try {
    const q = req.query.q || '';
    const results = containerService.search(q);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

router.post('/containers', (req, res, next) => {
  try {
    const created = containerService.addContainer({
      shipName: req.body.shipName || req.body.ship || req.body.cs,
      cargoType: req.body.cargoType || req.body.cargo || req.body.cc,
      priority: req.body.priority || req.body.cp
    });
    res.status(201).json({ message: `Container added to ${created.ship_id}`, container: created });
  } catch (err) {
    next(err);
  }
});

router.post('/containers/move', (req, res, next) => {
  try {
    const rawIds = req.body.ids || (req.body.id ? [req.body.id] : (req.body.containerId ? [req.body.containerId] : []));
    const targetStage = req.body.toStage !== undefined ? req.body.toStage : (req.body.nextStage !== undefined ? req.body.nextStage : 1);
    const result = containerService.moveContainers({
      ids: Array.isArray(rawIds) ? rawIds : [rawIds],
      toStage: Number(targetStage)
    });
    res.json({
      message: `${result.containers.length} container(s) moved to ${result.stageName}`,
      containers: result.containers
    });
  } catch (err) {
    next(err);
  }
});

router.post('/containers/:id/advance', (req, res, next) => {
  try {
    const result = containerService.advanceContainer(req.params.id);
    res.json({
      message: `${result.container.id} moved to ${result.stageName}`,
      container: result.container
    });
  } catch (err) {
    next(err);
  }
});

export default router;
