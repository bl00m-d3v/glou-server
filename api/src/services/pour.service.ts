import { prisma } from '../lib/prisma';
import { badRequest, conflict, notFound } from '../lib/errors';
import { inventoryService } from './inventory.service';
import { BOTTLE_SIZES, canonicalBottleSize } from '../../../shared/bottle-sizes';
import type { OpenBottleView, PreservationMethod } from '../../../shared/preservation';

// #1005: glasses served from an open bottle. The level follows through
// inventoryService.updateItem, so an emptied bottle is finished like any other.

/** Volume of a bottle in ml; 750 when its size is not one of the list. */
export function bottleMl(size: string | null): number {
  const known = size ? BOTTLE_SIZES.find((entry) => entry.value === canonicalBottleSize(size)) : undefined;
  return (known?.cl ?? 75) * 10;
}

/** The level left after `volumeMl` is served from a bottle at `fillLevel` % (null = full). */
export function levelAfter(fillLevel: number | null, size: string | null, volumeMl: number): number {
  return Math.max(0, Math.round((fillLevel ?? 100) - (volumeMl * 100) / bottleMl(size)));
}

async function openBottle(itemId: string) {
  const item = await prisma.inventoryItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: { product: { select: { category: true } } },
  });
  if (!item) throw notFound('ITEM_NOT_FOUND');
  if (item.product.category === 'cigar') throw badRequest('NOT_A_BOTTLE');
  if (!item.isOpened || item.fillLevel === 0 || item.writtenOffAt) throw conflict('NOT_OPEN');
  return item;
}

export const pourService = {
  async read(itemId: string): Promise<OpenBottleView> {
    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, deletedAt: null },
      select: { preservation: true, pours: { orderBy: { pouredAt: 'desc' }, take: 50 } },
    });
    if (!item) throw notFound('ITEM_NOT_FOUND');
    return {
      preservation: item.preservation as PreservationMethod | null,
      pours: item.pours.map(({ id, volumeMl, pouredAt }) => ({ id, volumeMl, pouredAt: pouredAt.toISOString() })),
    };
  },

  async pour(userId: string, itemId: string, volumeMl: number) {
    const item = await openBottle(itemId);
    const result = await inventoryService.updateItem(userId, itemId, { fillLevel: levelAfter(item.fillLevel, item.bottleSize, volumeMl) }, { slotChoice: 'auto' });
    if (!result) throw notFound('ITEM_NOT_FOUND');
    if ('conflict' in result) throw conflict('CONFLICT');
    await prisma.$transaction([
      prisma.pour.create({ data: { itemId, userId, volumeMl } }),
      prisma.inventoryItem.update({ where: { id: itemId }, data: { openReminderSentAt: null } }),
    ]);
    return { result, open: await this.read(itemId) };
  },

  /** Recording a method restarts no clock: only opening and serving do. */
  async setPreservation(itemId: string, preservation: PreservationMethod | null): Promise<OpenBottleView> {
    await openBottle(itemId);
    await prisma.inventoryItem.update({ where: { id: itemId }, data: { preservation, openReminderSentAt: null } });
    return this.read(itemId);
  },
};
