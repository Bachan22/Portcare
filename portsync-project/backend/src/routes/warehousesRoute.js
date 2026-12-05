import express from 'express';
import { warehouseService } from '../services/warehouseService.js';

const router = express.Router();

router.get('/warehouses', (req, res, next) => {
  try {
    res.json(warehouseService.getAllWithStats());
  } catch (err) {
    next(err);
  }
});

router.get('/warehouses/:id', (req, res, next) => {
  try {
    res.json(warehouseService.getDetails(req.params.id));
  } catch (err) {
    next(err);
  }
});

router.post('/warehouses/:id/inbound', (req, res, next) => {
  try {
    const result = warehouseService.inboundToWarehouse(req.params.id, req.body?.containerIds || [], req.user);
    res.json({ message: `Moved ${result.moved} container(s) into ${result.warehouse.name}`, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/warehouses/:id/move', (req, res, next) => {
  try {
    const toId = req.body?.toWarehouseId || req.body?.toId;
    const result = warehouseService.moveBetweenBlocks(req.params.id, toId, req.body?.containerIds || [], req.user);
    res.json({ message: `Moved ${result.moved} unit(s) to ${result.to.name}`, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/warehouses/:id/dispatch', (req, res, next) => {
  try {
    const result = warehouseService.dispatchFromWarehouse(req.params.id, req.body || {}, req.user);
    res.status(201).json({ message: `Dispatch ${result.dispatch.id} created from ${result.warehouse.name}`, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/warehouses/:id/empty', (req, res, next) => {
  try {
    const warehouse = warehouseService.emptyBlock(req.params.id, req.user);
    res.json({ message: `${warehouse.name} emptied (0% full)`, warehouse });
  } catch (err) {
    next(err);
  }
});

export default router;
