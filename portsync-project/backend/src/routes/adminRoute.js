import express from 'express';
import { reset } from '../db/reset.js';
import { publish } from '../events.js';
import { requireAdminAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

// Verify live Admin session on backend before opening Admin Dashboard
router.get('/admin/session', requireAdminAuth, (req, res) => {
  res.json({
    authorized: true,
    user: req.user
  });
});

const handleReset = (req, res, next) => {
  try {
    if (req.user && req.user.isAuthenticated && req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Access Denied: Administrator privileges required.' });
    }
    reset();
    publish({ type: 'DEMO_DATA_RESET', entity: 'all' });
    res.json({ message: 'Demo data reset', success: true });
  } catch (err) {
    next(err);
  }
};

router.post('/admin/reset', handleReset);
router.post('/reset', handleReset);

export default router;
