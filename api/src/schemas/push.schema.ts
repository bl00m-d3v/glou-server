import { z } from 'zod';
import { isPushEndpoint } from '../services/push.service';

export const pushSubscribeSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, 'Unknown push service'),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export const pushUnsubscribeSchema = z.object({ endpoint: z.string().max(1000) });
