import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authMiddleware, getClientIp } from '../middleware/auth.middleware';
import { aiService } from '../services/ai.service';
import { sommelierService, MAX_ACTIVE_SOMMELIER_JOBS } from '../services/sommelier.service';
import { notFound } from '../lib/errors';
import { SOMMELIER_DISH_MAX } from '../../../shared/ai';

const router = Router();
router.use(authMiddleware);

/** What the screens show, and where a photo or a question would be sent (#1000). */
router.get('/status', async (_req: Request, res: Response): Promise<void> => {
  res.json({ data: await aiService.status() });
});

// Each request costs model time (and quota online): throttled per member.
const sommelierLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => req.userId || getClientIp(req),
  message: { error: 'AI_LIMIT' },
});

const sommelierSchema = z.object({
  dish: z.string().trim().min(1).max(SOMMELIER_DISH_MAX),
  language: z.enum(['fr', 'en']).default('en'),
});

router.post('/sommelier', sommelierLimiter, async (req: Request, res: Response): Promise<void> => {
  const { dish, language } = sommelierSchema.parse(req.body);
  if (!(await aiService.isAvailable('text'))) {
    res.status(503).json({ error: 'AI_UNAVAILABLE' });
    return;
  }
  if (sommelierService.countActive() >= MAX_ACTIVE_SOMMELIER_JOBS) {
    res.status(503).json({ error: 'AI_LIMIT' });
    return;
  }
  res.status(202).json({ data: { jobId: sommelierService.createJob(req.userId, dish, language === 'fr' ? 'French' : 'English') } });
});

router.get('/sommelier/:id', (req: Request, res: Response): void => {
  const job = sommelierService.getJob(req.userId, String(req.params.id));
  if (!job) throw notFound('SOMMELIER_JOB_NOT_FOUND');
  res.json({ data: job });
});

export { router as aiRouter };
