import express from 'express';
import { z } from 'zod';
import { allocationService } from '../services/allocationService.js';

const router = express.Router();

const approveSchema = z.object({
  shipId: z.string({ required_error: 'Target vessel is required' }).min(1, 'Target vessel is required'),
  berthId: z.string({ required_error: 'Assigned berth is required' }).min(1, 'Assigned berth is required'),
  craneId: z.string({ required_error: 'Quay crane is required' }).min(1, 'Quay crane is required'),
  vehicleId: z.string({ required_error: 'Terminal vehicle is required' }).min(1, 'Terminal vehicle is required'),
  driverName: z.string({ required_error: 'Qualified driver is required' }).min(1, 'Qualified driver is required'),
  warehouseName: z.string().optional(),
  dispatchRoute: z.string({ required_error: 'Outbound dispatch route is required' }).min(1, 'Outbound dispatch route is required')
});

router.get('/allocation/recommend', (req, res, next) => {
  try {
    const shipId = req.query.ship;
    if (!shipId) {
      return res.status(400).json({ error: 'ship query parameter is required' });
    }
    const recommendations = allocationService.getRecommendations(shipId);
    res.json(recommendations);
  } catch (err) {
    next(err);
  }
});

router.post('/allocation/approve', (req, res, next) => {
  try {
    const payload = approveSchema.parse({
      shipId: req.body.shipId || req.body.shipName || req.body.ship || req.body.s,
      berthId: req.body.berthId || req.body.berth || req.body.b,
      craneId: req.body.craneId || req.body.crane || req.body.cr,
      vehicleId: req.body.vehicleId || req.body.vehicle || req.body.truck || req.body.tk,
      driverName: req.body.driverName || req.body.driver || req.body.dr,
      warehouseName: req.body.warehouseName || req.body.warehouse || req.body.wh,
      dispatchRoute: req.body.dispatchRoute || req.body.dispatch || req.body.dp
    });

    const result = allocationService.approveAllocation(payload);
    res.json({
      message: `${result.ship} approved and docked at Berth ${result.berth}`,
      allocation: result
    });
  } catch (err) {
    next(err);
  }
});

const quickSchema = z.object({
  shipId: z.string().min(1, 'Ship ID or name is required'),
  berthId: z.string().optional()
});

router.post('/allocation/quick', (req, res, next) => {
  try {
    const payload = quickSchema.parse({
      shipId: req.body.shipId || req.body.ship,
      berthId: req.body.berthId || req.body.berth
    });
    const result = allocationService.quickAllocate(payload);
    res.json({
      message: `${result.ship} quick-allocated to Berth ${result.berth}`,
      allocation: result
    });
  } catch (err) {
    next(err);
  }
});

export default router;
