import express from 'express';
import { assistantService } from '../services/assistantService.js';
import { llmService } from '../services/llmService.js';
import { requireAdminAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/assistant', async (req, res, next) => {
  try {
    const question = req.body.question || req.body.q || req.body.message || '';
    if (!String(question).trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }
    const sessionKey = (req.user && req.user.id) || req.ip || 'anon';
    const history = Array.isArray(req.body.history) ? req.body.history : [];
    const result = await assistantService.answer(String(question), { sessionKey, history });
    const payload = {
      question: String(question),
      answer: result.answer,
      source: result.source
    };
    if (result.model) payload.model = result.model;
    if (result.fallbackReason) payload.fallbackReason = result.fallbackReason;
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get('/assistant/health', requireAdminAuth, (req, res) => {
  res.json(llmService.getHealth());
});

export default router;
