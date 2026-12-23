import { z } from 'zod';
import { POUR_MAX_ML, PRESERVATION_METHODS } from '../../../shared/preservation';

export const pourSchema = z.object({ volumeMl: z.number().int().min(1).max(POUR_MAX_ML) }).strict();
export const preservationSchema = z.object({ preservation: z.enum(PRESERVATION_METHODS).nullable() }).strict();
