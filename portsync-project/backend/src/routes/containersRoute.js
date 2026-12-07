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
    const rawIds = req.body.container_ids || req.body.ids || (req.body.id ? [req.body.id] : (req.body.containerId ? [req.body.containerId] : (req.body.container_id ? [req.body.container_id] : [])));
    const advanceEach = Boolean(req.body.advanceEach) || req.body.toStage === 'next' || (req.body.toStage === undefined && req.body.nextStage === undefined && Array.isArray(req.body.container_ids));
    const targetStage = req.body.toStage !== undefined ? req.body.toStage : (req.body.nextStage !== undefined ? req.body.nextStage : 1);
    const result = containerService.moveContainers({
      ids: Array.isArray(rawIds) ? rawIds : [rawIds],
      toStage: Number(targetStage),
      advanceEach,
      actor: req.user
    });
    res.json({
      message: result.mixedStages
        ? `${result.containers.length} container(s) advanced to their next stage`
        : `${result.containers.length} container(s) moved to ${result.stageName}`,
      containers: result.containers
    });
  } catch (err) {
    next(err);
  }
});

function handleClaimRequest(req, res, next, forceAtomic = false) {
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
    const requestedDriverId = req.body && req.body.driver_id ? String(req.body.driver_id).trim() : '';
    if (role === 'truck_driver' && requestedDriver && requestedDriver.toLowerCase() !== String(req.user.full_name || '').trim().toLowerCase()) {
      return res.status(403).json({
        error: `Access Denied: You can only claim containers for your own driver profile (${req.user.full_name}).`
      });
    }

    const rawIds = req.body?.container_ids || req.body?.containerIds || req.body?.ids || (req.body?.id ? [req.body.id] : (req.body?.containerId ? [req.body.containerId] : []));
    const containerIds = Array.isArray(rawIds) ? rawIds : [rawIds];
    const effectiveDriverName = isAdmin ? (requestedDriver || (!requestedDriverId ? req.user.full_name : '')) : req.user.full_name;
    const atomic = forceAtomic || Boolean(req.body && req.body.atomic);

    const result = containerService.claimContainers({
      containerIds,
      driverName: effectiveDriverName,
      driverId: requestedDriverId,
      actor: req.user,
      atomic
    });

    if (result.claimed.length === 0 && result.failed.length > 0) {
      const hasAlreadyClaimed = result.failed.some(f => f.status === 'already_claimed' || f.status === 'already_claimed_by_you');
      const hasConflict = atomic || hasAlreadyClaimed || result.failed.some(f => f.status === 'conflict' || f.status === 'unavailable' || f.status === 'ineligible');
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
        ok: true,
        message: `Claimed ${result.claimed.length} of ${containerIds.length} container(s); ${result.failed.length} could not be claimed.`,
        partial: true,
        ...result
      });
    }

    return res.status(200).json({
      ok: true,
      message: `${result.claimed.length} container(s) claimed & loaded to quay slot for ${result.claimedBy}.`,
      partial: false,
      ...result
    });
  } catch (err) {
    next(err);
  }
}

router.post('/containers/claim', (req, res, next) => handleClaimRequest(req, res, next, false));
router.post('/driver/claim-batch', (req, res, next) => handleClaimRequest(req, res, next, true));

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
