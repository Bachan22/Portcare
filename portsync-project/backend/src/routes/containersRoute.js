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
      toStage: Number(targetStage),
      actor: req.user
    });
    res.json({
      message: `${result.containers.length} container(s) moved to ${result.stageName}`,
      containers: result.containers
    });
  } catch (err) {
    next(err);
  }
});

router.post('/containers/claim', (req, res, next) => {
  try {
    if (!req.user || !req.user.isAuthenticated) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in as a certified Driver or Admin to claim containers.'
      });
    }

    const role = req.user.role;
    const isAdmin = role === 'admin' || role === 'super_admin';
    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    const hasDriverClaimPerm = role === 'truck_driver' && (perms.includes('containers:claim') || perms.includes('drivers:trip_update'));

    if (!isAdmin && !hasDriverClaimPerm) {
      return res.status(403).json({
        error: `Access Denied: Role "${role}" does not have permission to claim manifest containers.`
      });
    }

    const requestedDriver = req.body && req.body.driverName ? String(req.body.driverName).trim() : '';
    if (role === 'truck_driver' && requestedDriver && requestedDriver.toLowerCase() !== String(req.user.full_name || '').trim().toLowerCase()) {
      return res.status(403).json({
        error: `Access Denied: You can only claim containers for your own driver profile (${req.user.full_name}).`
      });
    }

    const rawIds = req.body?.containerIds || req.body?.ids || (req.body?.id ? [req.body.id] : (req.body?.containerId ? [req.body.containerId] : []));
    const containerIds = Array.isArray(rawIds) ? rawIds : [rawIds];
    const effectiveDriverName = isAdmin ? (requestedDriver || req.user.full_name) : req.user.full_name;

    const result = containerService.claimContainers({
      containerIds,
      driverName: effectiveDriverName,
      actor: req.user
    });

    if (result.claimed.length === 0 && result.failed.length > 0) {
      const hasAlreadyClaimed = result.failed.some(f => f.status === 'already_claimed' || f.status === 'already_claimed_by_you');
      const hasConflict = hasAlreadyClaimed || result.failed.some(f => f.status === 'conflict' || f.status === 'unavailable' || f.status === 'ineligible');
      const hasNotFound = result.failed.some(f => f.status === 'not_found');
      if (hasConflict) {
        return res.status(200).json({
          ok: false,
          code: hasAlreadyClaimed ? 'ALREADY_CLAIMED' : 'CONFLICT',
          message: result.failed[0].reason || 'Container is already claimed or unavailable',
          ...result
        });
      }
      return res.status(hasNotFound ? 404 : 400).json({
        error: result.failed[0].reason || 'No containers could be claimed',
        message: result.failed[0].reason || 'No containers could be claimed',
        ...result
      });
    }

    if (result.failed.length > 0) {
      return res.status(207).json({
        message: `Claimed ${result.claimed.length} of ${containerIds.length} container(s); ${result.failed.length} could not be claimed.`,
        partial: true,
        ...result
      });
    }

    return res.status(200).json({
      message: `${result.claimed.length} container(s) claimed & loaded to quay slot for ${result.claimedBy}.`,
      partial: false,
      ...result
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
