import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AppError, notFound, badRequest } from '../lib/errors';
import { categorySchema } from '../lib/category';
import { vintageSchema } from '../lib/years';
import { itemUnits } from '../lib/finished-item';
import { withoutMoney } from '../lib/viewer';
import { productService } from './product.service';
import { inventoryService } from './inventory.service';
import { bulkStockService } from './bulk-stock.service';
import { tastingsService } from './tastings.service';
import { statsService } from './stats.service';
import { getSuggestions } from './consumption-plan.service';
import { createWishlistItem } from './wishlist.service';
import { auditLog } from './audit.service';
import { inventoryInputSchema } from '../schemas/inventory.schema';
import { tastingCreateSchema } from '../schemas/tastings.schema';
import { wishlistCreateSchema } from '../schemas/wishlist.schema';
import { NAME_MAX_LENGTH } from '../../../shared/product';

// #997: what an outside AI assistant can do, served both as MCP tools
// (routes/assistant.router.ts) and as a plain HTTP API. Every call goes to the
// audit log; a write also lands in the wine's history, like a member's.
// Nothing here deletes anything.

export interface AssistantCaller {
  userId: string;
  /** #1012: reads only, without prices. */
  isViewer: boolean;
  ip: string;
}

export interface AssistantTool {
  name: string;
  description: string;
  writes: boolean;
  input: z.ZodObject;
  run(args: never, caller: AssistantCaller): Promise<unknown>;
}

function tool<S extends z.ZodObject>(definition: {
  name: string; description: string; writes: boolean; input: S;
  run(args: z.output<S>, caller: AssistantCaller): Promise<unknown>;
}): AssistantTool {
  return definition;
}

const SEARCH_LIMIT = 50;

type Family = Awaited<ReturnType<typeof productService.list>>['data'][number];

const unitsOf = (family: Pick<Family, 'items'>) => family.items.reduce((sum, item) => sum + itemUnits(item), 0);

/** A wine in a few fields, so a long list stays readable for the assistant. */
function summary(family: Family) {
  const { id, category, name, producer, vintage, color, region, appellation, grapeVarieties, format,
    peakMaturityFrom, peakMaturityTo, alertStatus, tags } = family;
  return {
    id, category, name, producer, vintage, color, region, appellation, grapeVarieties, format,
    peakMaturityFrom, peakMaturityTo, alertStatus, tags,
    inStock: unitsOf(family),
    cellarIds: [...new Set(family.items.map((item) => item.cellarId).filter(Boolean))],
  };
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const productId = z.string().guid().describe('Wine id, as given by search_bottles');

export const ASSISTANT_TOOLS: readonly AssistantTool[] = [
  tool({
    name: 'search_bottles',
    description: 'Wines, spirits and cigars of the cellar. Every word of the query must be found in the name, producer, vintage, region, appellation, colour, grapes or tags. Use it to choose a bottle for a dish.',
    writes: false,
    input: z.object({
      query: z.string().max(200).optional(),
      category: categorySchema.optional(),
      inStockOnly: z.boolean().default(true),
      limit: z.number().int().min(1).max(200).default(SEARCH_LIMIT),
    }),
    async run({ query, category, inStockOnly, limit }) {
      const { data } = await productService.list();
      const words = fold(query ?? '').split(/\s+/).filter(Boolean);
      const found = data.filter((family) => {
        if (category && family.category !== category) return false;
        if (inStockOnly && unitsOf(family) === 0) return false;
        const text = fold([family.name, family.producer, family.vintage, family.region, family.appellation,
          family.color, JSON.stringify(family.grapeVarieties), family.tags.join(' ')].join(' '));
        return words.every((word) => text.includes(word));
      });
      return { total: found.length, bottles: found.slice(0, limit).map(summary) };
    },
  }),
  tool({
    name: 'get_bottle',
    description: 'Everything known about one wine: its description, the bottles in each cellar and the tasting notes.',
    writes: false,
    input: z.object({ productId }),
    async run({ productId: id }) {
      const detail = await productService.get(id);
      if (!detail) throw notFound('PRODUCT_NOT_FOUND');
      const { history: _history, userId: _userId, updatedBy: _updatedBy, ...family } = detail;
      return family;
    },
  }),
  tool({
    name: 'list_cellars',
    description: 'The cellars, with their ids.',
    writes: false,
    input: z.object({}),
    async run() {
      return { cellars: await prisma.cellar.findMany({ select: { id: true, name: true, type: true }, orderBy: { name: 'asc' } }) };
    },
  }),
  tool({
    name: 'stats',
    description: 'How many bottles, cigars and cellars there are, and how many reminders are due today.',
    writes: false,
    input: z.object({}),
    async run(_args, { userId }) {
      return statsService.getSidebarCounts(userId);
    },
  }),
  tool({
    name: 'what_to_open_tonight',
    description: 'Glou\'s suggestions: opened bottles to finish, then wines at their peak.',
    writes: false,
    input: z.object({ limit: z.number().int().min(1).max(20).default(5) }),
    async run({ limit }) {
      return { suggestions: await getSuggestions(limit) };
    },
  }),
  tool({
    name: 'drink_bottle',
    description: 'Takes bottles (or cigars) of a wine out of the cellar as drunk (smoked). Opened ones go first. Only when the user says they drank it.',
    writes: true,
    input: z.object({ productId, count: z.number().int().min(1).max(100).default(1) }),
    async run({ productId: id, count }, { userId, ip }) {
      const outcome = await bulkStockService.drink(userId, { items: [{ productId: id, count }] });
      for (const entry of outcome.entries) {
        void auditLog({ userId, ip, status: 'success', ...entry });
      }
      return { drunk: count, productId: id };
    },
  }),
  tool({
    name: 'add_bottle',
    description: 'Adds bottles to the cellar. An opened bottle cannot be added this way.',
    writes: true,
    input: z.object({
      category: categorySchema,
      name: z.string().min(1).max(NAME_MAX_LENGTH),
      producer: z.string().min(1).max(NAME_MAX_LENGTH),
      vintage: vintageSchema().optional(),
      quantity: z.number().int().min(1).max(100).default(1),
      cellarId: z.string().guid().optional(),
      region: z.string().max(200).optional(),
      color: z.string().max(50).optional().describe('Wine colour, as used by Glou: red, white, rose, orange…'),
      alcoholDegree: z.number().min(0).max(100).optional(),
      purchasePrice: z.number().min(0).optional().describe('Price of one bottle'),
      notes: z.string().max(2000).optional(),
    }),
    async run(args, { userId, ip }) {
      const data = inventoryInputSchema.parse(args);
      const item = await inventoryService.createItem(userId, data);
      void auditLog({ userId, ip, action: 'CREATE', status: 'success', bottleId: item.id, productId: item.productId, details: { category: data.category } });
      return { productId: item.productId, itemId: item.id };
    },
  }),
  tool({
    name: 'add_tasting_note',
    description: 'Records a tasting of a wine of the cellar.',
    writes: true,
    input: z.object({
      productId,
      rating: z.number().int().min(1).max(5).optional(),
      notes: z.string().max(5000).optional(),
      foodPairing: z.string().max(500).optional(),
      context: z.string().max(200).optional(),
      tastedAt: z.string().date().optional().describe('YYYY-MM-DD, today when absent'),
    }),
    async run(args, { userId }) {
      const note = await tastingsService.create(userId, tastingCreateSchema.parse(args));
      return { tastingId: note.id };
    },
  }),
  tool({
    name: 'add_to_wishlist',
    description: 'Adds a wine to the caller\'s wish list.',
    writes: true,
    input: z.object({
      category: categorySchema,
      name: z.string().min(1).max(200),
      producer: z.string().max(200).optional(),
      vintage: vintageSchema().optional(),
      targetQuantity: z.number().int().min(1).max(1000).default(1),
      notes: z.string().max(2000).optional(),
    }),
    async run(args, { userId }) {
      const wish = await createWishlistItem(userId, wishlistCreateSchema.parse(args));
      return { wishId: wish.id };
    },
  }),
];

/** The tools a caller is offered: a viewer (#1012) gets the reads. */
export const toolsFor = (caller: Pick<AssistantCaller, 'isViewer'>) =>
  ASSISTANT_TOOLS.filter((entry) => !entry.writes || !caller.isViewer);

export async function runAssistantTool(
  name: string, rawArgs: unknown, caller: AssistantCaller, via: 'mcp' | 'api',
): Promise<unknown> {
  const entry = ASSISTANT_TOOLS.find((candidate) => candidate.name === name);
  if (!entry) throw notFound('UNKNOWN_TOOL');
  const log = (status: 'success' | 'error' | 'validation_error') =>
    auditLog({ userId: caller.userId, ip: caller.ip, action: 'ASSISTANT_CALL', status, details: { tool: name, via } });
  if (entry.writes && caller.isViewer) {
    await log('error');
    throw new AppError(403, 'READ_ONLY_ACCOUNT');
  }
  const parsed = entry.input.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    await log('validation_error');
    throw badRequest('VALIDATION_ERROR', { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
  }
  try {
    const result = await entry.run(parsed.data as never, caller);
    await log('success');
    return caller.isViewer ? withoutMoney(result) : JSON.parse(JSON.stringify(result));
  } catch (error) {
    await log('error');
    throw error;
  }
}
