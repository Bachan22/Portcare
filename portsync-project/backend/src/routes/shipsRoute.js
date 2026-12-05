import express from 'express';
import { z } from 'zod';
import { shipService } from '../services/shipService.js';

const router = express.Router();

const registerShipSchema = z.object({
  name: z.string().min(1, 'Ship name is required'),
  priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
  cargo_type: z.string().default('General'),
  container_count: z.number().int().min(1).max(40).default(6),
  eta_min: z.number().int().min(0).default(15)
});

router.get('/ships', (req, res, next) => {
  try {
    const ships = shipService.getAll();
    res.json(ships);
  } catch (err) {
    next(err);
  }
});

router.post('/ships', (req, res, next) => {
  try {
    const validated = registerShipSchema.parse({
      name: req.body.name || req.body.n,
      priority: req.body.priority || req.body.pr || 'Medium',
      cargo_type: req.body.cargo_type || req.body.type || 'General',
      container_count: req.body.container_count !== undefined ? Number(req.body.container_count) : (req.body.c !== undefined ? Number(req.body.c) : 6),
      eta_min: req.body.eta_min !== undefined ? Number(req.body.eta_min) : (req.body.eta !== undefined ? Number(req.body.eta) : 15)
    });
    const created = shipService.registerShip(validated);
    res.status(201).json({ message: `${created.name} added to the queue`, ship: created });
  } catch (err) {
    next(err);
  }
});

router.post('/ships/generate', (req, res, next) => {
  try {
    const count = req.body && req.body.count !== undefined ? Number(req.body.count) : 3;
    const ships = shipService.generateSampleArrivals(count, req.user);
    res.status(201).json({ message: `Generated ${ships.length} vessel arrival(s)`, ships });
  } catch (err) {
    next(err);
  }
});

router.post('/ships/arrive', (req, res, next) => {
  try {
    const name = req.body.name || req.body.id || req.body.shipId;
    const updated = shipService.markArrived(name);
    res.json({ message: `${updated.name} has arrived`, ship: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/ships/:id/arrive', (req, res, next) => {
  try {
    const updated = shipService.markArrived(req.params.id);
    res.json({ message: `${updated.name} has arrived`, ship: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/ships/depart', (req, res, next) => {
  try {
    const name = req.body.name || req.body.id || req.body.shipId;
    const confirm = req.body && req.body.confirm === true;
    const result = shipService.departShip(name, req.user, confirm);
    if (result && result.needsConfirm) {
      return res.json(result);
    }
    res.json({ message: `${result.name} departed`, ship: result });
  } catch (err) {
    next(err);
  }
});

router.post('/ships/:id/depart', (req, res, next) => {
  try {
    const confirm = (req.body && req.body.confirm === false) ? false : true;
    const result = shipService.departShip(req.params.id, req.user, confirm);
    if (result && result.needsConfirm) {
      return res.json(result);
    }
    res.json({ message: `${result.name} departed`, ship: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/ships/:id', (req, res, next) => {
  try {
    const result = shipService.removeShip(req.params.id);
    res.json({ message: `${result.ship} removed`, success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
