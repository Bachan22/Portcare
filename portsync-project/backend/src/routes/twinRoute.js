import express from 'express';
import { twinService } from '../services/twinService.js';

const router = express.Router();

const handleTwinSnapshot = (req, res, next) => {
  try {
    const snapshot = twinService.getTwinSnapshot();
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
};

router.get('/twin', handleTwinSnapshot);
router.get('/twin/snapshot', handleTwinSnapshot);

router.post('/twin/scenario', (req, res, next) => {
  try {
    const result = twinService.calculateScenario({
      cranesDown: req.body.cranesDown !== undefined ? req.body.cranesDown : (req.body.cd !== undefined ? req.body.cd : 0),
      extraShips: req.body.extraShips !== undefined ? req.body.extraShips : (req.body.xs !== undefined ? req.body.xs : 0)
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/twin/simulate', (req, res, next) => {
  try {
    const result = twinService.runSimulation(req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
