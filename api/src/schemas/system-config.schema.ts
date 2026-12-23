import { z } from 'zod';
import { SMTP_SECURITY_MODES } from '../../../shared/admin-config';
import { AI_MODES, AI_PROVIDERS, SOMMELIER_FIELDS } from '../../../shared/ai';

// #198: admin config endpoints wrote req.body straight to the DB/crypto
// layer with no shape or type check. Every field is optional — the service
// layer does a partial patch (`if (data.X !== undefined) update.X = ...`).

export const smtpConfigSchema = z.object({
  smtpEnabled: z.boolean().optional(),
  smtpHost: z.string().optional().nullable(),
  smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
  smtpUser: z.string().optional().nullable(),
  smtpPass: z.string().optional().nullable(),
  smtpFrom: z.string().optional().nullable(),
  smtpSecurity: z.enum(SMTP_SECURITY_MODES).optional(),
});

// #636: the SMTP test sends to this address, or only opens a connection
// without one. The admin's step-up fields are read by adminReauthSchema.
export const smtpTestSchema = z.object({
  email: z.string().email().optional(),
});

export const gotifyConfigSchema = z.object({
  gotifyEnabled: z.boolean().optional(),
  gotifyUrl: z.string().url().optional().nullable(),
  gotifyToken: z.string().optional().nullable(),
});

/** FEAT-121: the enrichment sources' switches, saved together (both are sent). */
export const enrichmentConfigSchema = z.object({
  enrichmentVivinoEnabled: z.boolean(),
  enrichmentLinkEnabled: z.boolean(),
});

/** #1000. A key absent is kept, null deletes it. */
const apiKeySchema = z.string().trim().min(8).max(500).regex(/^[\x21-\x7e]+$/).nullable().optional();
export const aiConfigSchema = z.object({
  aiMode: z.enum(AI_MODES),
  aiProvider: z.enum(AI_PROVIDERS),
  aiModel: z.string().trim().max(200).regex(/^[\w./:-]*$/).nullable().transform((value) => value || null),
  aiSommelierFields: z.array(z.enum(SOMMELIER_FIELDS)).max(SOMMELIER_FIELDS.length),
  openrouterKey: apiKeySchema,
  mistralKey: apiKeySchema,
});

export const openRouterCodeSchema = z.object({ code: z.string().trim().min(1).max(500) });

export type SmtpConfigInput = z.infer<typeof smtpConfigSchema>;
export type GotifyConfigInput = z.infer<typeof gotifyConfigSchema>;
