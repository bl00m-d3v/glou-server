import crypto from 'crypto';
import { prisma, type PrismaClientOrTx } from '../lib/prisma';
import type { AssistantAccess } from '../../../shared/assistant';

// #997: the token a member gives their own AI assistant. Only its hash is
// stored; the value is shown once. One per member: a new one replaces it.

export const ASSISTANT_TOKEN_PREFIX = 'glou_ai_';

const hashOf = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export const assistantTokenService = {
  async create(userId: string): Promise<string> {
    const token = `${ASSISTANT_TOKEN_PREFIX}${crypto.randomBytes(32).toString('base64url')}`;
    const fresh = { tokenHash: hashOf(token), createdAt: new Date(), lastUsedAt: null };
    await prisma.assistantToken.upsert({ where: { userId }, create: { userId, ...fresh }, update: fresh });
    return token;
  },

  /** Also called wherever the member's other accesses are cut (password change, reset, deactivation). */
  async revoke(userId: string, client: PrismaClientOrTx = prisma): Promise<boolean> {
    const { count } = await client.assistantToken.deleteMany({ where: { userId } });
    return count > 0;
  },

  async access(userId: string): Promise<Pick<AssistantAccess, 'createdAt' | 'lastUsedAt'>> {
    const row = await prisma.assistantToken.findUnique({ where: { userId }, select: { createdAt: true, lastUsedAt: true } });
    return { createdAt: row?.createdAt.toISOString() ?? null, lastUsedAt: row?.lastUsedAt?.toISOString() ?? null };
  },

  /** The member `token` acts for, or null. */
  async authenticate(token: string): Promise<{ userId: string; isViewer: boolean } | null> {
    if (!token.startsWith(ASSISTANT_TOKEN_PREFIX)) return null;
    const row = await prisma.assistantToken.findUnique({
      where: { tokenHash: hashOf(token) },
      select: { id: true, userId: true, user: { select: { isActive: true, isViewer: true } } },
    });
    if (!row || !row.user.isActive) return null;
    await prisma.assistantToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
    return { userId: row.userId, isViewer: row.user.isViewer };
  },
};
