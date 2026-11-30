import express from 'express';
import { z } from 'zod';
import { craneTaskService } from '../services/craneTaskService.js';
import { requireRole } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/crane-tasks', (req, res, next) => {
  try {
    const craneId = req.query.craneId;
    if (craneId) {
      const tasks = craneTaskService.getTasksByCrane(craneId);
      return res.json(tasks);
    }
    const all = craneTaskService.getAllTasks();
    res.json(all);
  } catch (err) {
    next(err);
  }
});

const statusSchema = z.object({
  status: z.enum(['Pending', 'In Progress', 'Paused', 'Completed', 'Breakdown']),
  notes: z.string().optional()
});

router.post('/crane-tasks/:id/status', (req, res, next) => {
  try {
    const { status, notes } = statusSchema.parse(req.body);
    const updated = craneTaskService.updateTaskStatus(req.params.id, status, notes);
    res.json({ message: `Crane task ${updated.id} status updated to ${updated.status}`, task: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/crane-tasks/:id/increment', (req, res, next) => {
  try {
    const updated = craneTaskService.incrementContainer(req.params.id);
    res.json({ message: 'Container count incremented', task: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/crane-tasks', requireRole('admin', 'super_admin', 'port_manager', 'berth_manager'), (req, res, next) => {
  try {
    const task = craneTaskService.createTask(req.body);
    res.status(201).json({ message: 'Crane task assigned', task });
  } catch (err) {
    next(err);
  }
});

export default router;
