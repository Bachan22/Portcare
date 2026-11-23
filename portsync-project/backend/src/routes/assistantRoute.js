import express from 'express';
import { assistantService } from '../services/assistantService.js';

const router = express.Router();

router.post('/assistant', async (req, res, next) => {
  try {
    const question = req.body.question || req.body.q || req.body.message || '';
    if (!question.trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }
    const answer = await assistantService.answer(question);
    res.json({ question, answer });
  } catch (err) {
    next(err);
  }
});

export default router;
