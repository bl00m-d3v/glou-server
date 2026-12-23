import type { BottleRecord } from '@prisma/client';
import { prisma, type PrismaClientOrTx } from '../lib/prisma';
import { conflict, notFound } from '../lib/errors';
import { purchaseDayFromInput, purchaseDayOf } from '../lib/product-fields';
import { summarizeStock, unitKind } from '../../../shared/units';
import type { BottleLeftReason, BottleRecordList, BottleRecordView, ScannedBottle } from '../../../shared/bottle-record';
import type { BottleRecordInput, BottleRecordPatch } from '../schemas/bottle-record.schema';

/**
 * #1028: optional records of single bottles. They belong to the wine, not to a
 * line of bottles, so opening, moving or splitting a line changes nothing
 * here. The count of bottles stays the reference: a record cannot be added or
 * brought back beyond it, and when bottles leave by any other path the excess
 * is reported (`unresolved`) for the member to say which left.
 */

const view = (record: BottleRecord): BottleRecordView => ({
  id: record.id,
  acquiredAt: purchaseDayOf(record.acquiredAt),
  source: record.source,
  price: record.price === null ? null : Number(record.price),
  note: record.note,
  leftAt: purchaseDayOf(record.leftAt),
  leftReason: record.leftReason as BottleLeftReason | null,
});

/** The wine's bottles in the cellar; null when it is unknown, trashed or a cigar. */
async function bottlesInStock(client: PrismaClientOrTx, productId: string): Promise<number | null> {
  const product = await client.product.findFirst({
    where: { id: productId, deletedAt: null, category: { not: 'cigar' } },
    select: { category: true, items: true },
  });
  return product ? summarizeStock(product.items, { kind: unitKind(product.category) }).units : null;
}

/** Locks the wine, so two additions cannot both take the last bottle. */
async function roomFor(tx: PrismaClientOrTx, productId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "products" WHERE "id" = ${productId} FOR UPDATE`;
  const inStock = await bottlesInStock(tx, productId);
  if (inStock === null) throw notFound('PRODUCT_NOT_FOUND');
  const present = await tx.bottleRecord.count({ where: { productId, leftAt: null } });
  if (present >= inStock) throw conflict('RECORDS_EXCEED_STOCK');
}

const data = (input: BottleRecordInput) => ({
  ...(input.acquiredAt !== undefined && { acquiredAt: purchaseDayFromInput(input.acquiredAt) }),
  ...(input.source !== undefined && { source: input.source || null }),
  ...(input.price !== undefined && { price: input.price }),
  ...(input.note !== undefined && { note: input.note || null }),
});

export const bottleRecordService = {
  async list(productId: string): Promise<BottleRecordList> {
    const inStock = await bottlesInStock(prisma, productId);
    if (inStock === null) throw notFound('PRODUCT_NOT_FOUND');
    const records = await prisma.bottleRecord.findMany({
      where: { productId },
      orderBy: [{ acquiredAt: 'asc' }, { createdAt: 'asc' }],
    });
    const present = records.filter((record) => record.leftAt === null).length;
    return { records: records.map(view), inStock, unresolved: Math.max(0, present - inStock) };
  },

  /** #1030: what a scanned label opens. */
  async get(id: string): Promise<ScannedBottle> {
    const record = await prisma.bottleRecord.findUnique({
      where: { id },
      include: { product: { select: { id: true, name: true, producer: true, vintage: true } } },
    });
    const inStock = record && await bottlesInStock(prisma, record.productId);
    if (!record || inStock === null) throw notFound('BOTTLE_RECORD_NOT_FOUND');
    return { record: view(record), product: record.product, inStock };
  },

  async create(productId: string, input: BottleRecordInput): Promise<BottleRecordView> {
    return prisma.$transaction(async (tx) => {
      await roomFor(tx, productId);
      return view(await tx.bottleRecord.create({ data: { productId, ...data(input) } }));
    });
  },

  async update(id: string, patch: BottleRecordPatch, today: Date): Promise<{ productId: string; record: BottleRecordView }> {
    return prisma.$transaction(async (tx) => {
      const current = await tx.bottleRecord.findUnique({ where: { id } });
      if (!current) throw notFound('BOTTLE_RECORD_NOT_FOUND');
      const returning = patch.leftReason === null && current.leftAt !== null;
      if (returning) await roomFor(tx, current.productId);
      const record = await tx.bottleRecord.update({
        where: { id },
        data: {
          ...data(patch),
          ...(patch.leftReason === null && { leftReason: null, leftAt: null }),
          // The day it left is kept when only the reason is corrected.
          ...(patch.leftReason && { leftReason: patch.leftReason, leftAt: current.leftAt ?? today }),
        },
      });
      return { productId: current.productId, record: view(record) };
    });
  },

  async remove(id: string): Promise<string> {
    const current = await prisma.bottleRecord.findUnique({ where: { id }, select: { productId: true } });
    if (!current) throw notFound('BOTTLE_RECORD_NOT_FOUND');
    await prisma.bottleRecord.deleteMany({ where: { id } });
    return current.productId;
  },
};
