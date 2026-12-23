import { prisma, type PrismaClientOrTx } from '../lib/prisma';
import { CreateCellarInput, UpdateCellarInput } from '../schemas/cellar.schema';
import type { Cellar, Prisma } from '@prisma/client';
import { IN_STOCK_ITEM_FILTER, itemUnits, slotCapacity, unitKind } from '../lib/finished-item';
import { UNIT_SLOTS, servedSlots } from '../lib/product-fields';
import { UNIT_COUNT_SELECT, sumTotals, type UnitTotalsRow } from '../lib/stock-units';
import type { CellarStats, GridLine } from '../../../shared/cellar';
import { SLOTS_OUTSIDE_GRID, type SlotsOutsideGridDetails } from '../../../shared/product';
import { AppError, badRequest } from '../lib/errors';
import { hasPlace } from '../../../shared/cellar-layout';

/** GET /api/cellars/:id/grid (FEAT-68, FEAT-93). */
export interface CellarGrid {
  cellar: Cellar;
  items: GridLine[];
}

/**
 * #433 + #573 + #471 (FEAT-96): a cellar card counts and values what the
 * cellar still holds, in bottles and cigars (`itemUnits`) and with the value
 * rule of the analytics (`itemValue`, #594) — the same figures as the sidebar
 * and the analytics. A finished or written-off unit stays in the inventory for
 * its history, but is neither counted nor valued here.
 */
const CELLAR_STOCK_SELECT = {
  ...UNIT_COUNT_SELECT,
  cellarId: true,
  productId: true,
  product: { select: { category: true, reminderDate: true } },
} satisfies Prisma.InventoryItemSelect;

type CellarStockRow = UnitTotalsRow & {
  cellarId: string | null;
  productId: string;
  product: { reminderDate: Date | null };
};

/** End of "today" in the instance's time zone (`TZ`, #575), like the sidebar's reminder count. */
function endOfToday(): Date {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return today;
}

function cellarStats(rows: CellarStockRow[], today: Date): CellarStats {
  const { bottles, cigars, value } = sumTotals(rows);
  // #471: the reminder is on the family — a wine with 6 bottles here is one reminder.
  const dueFamilies = new Set(
    rows.filter((row) => row.product.reminderDate != null && row.product.reminderDate <= today).map((row) => row.productId),
  );
  return {
    bottles,
    cigars,
    totalItems: bottles + cigars,
    estimatedValue: value > 0 ? value : null,
    alertCount: dueFamilies.size,
  };
}

/**
 * #852: a grid made smaller (or removed) must not hide the copies placed in
 * the cells it takes away — they would stay placed, on no cell of the plan.
 * The edit is refused with those cells, to empty or move first.
 */
async function assertNoSlotOutside(
  tx: PrismaClientOrTx,
  cellar: { id: string; columns: number | null; rows: number | null; depth?: number; disabledSlots?: string[] },
  data: UpdateCellarInput,
): Promise<void> {
  const columns = data.columns !== undefined ? data.columns : cellar.columns;
  const rows = data.rows !== undefined ? data.rows : cellar.rows;
  if (cellar.columns == null || cellar.rows == null) return; // no grid, no slot
  const next = {
    columns, rows,
    depth: data.depth ?? cellar.depth ?? 1,
    disabledSlots: data.disabledSlots ?? cellar.disabledSlots ?? [],
  };
  const unchanged = columns != null && rows != null && columns >= cellar.columns && rows >= cellar.rows
    && next.depth >= (cellar.depth ?? 1) && next.disabledSlots.every((name) => cellar.disabledSlots?.includes(name));
  if (unchanged) return;
  // #1008: a cell disabled or a depth taken away hides its copy just as a smaller grid does.
  const placed = await tx.itemSlot.findMany({
    where: { cellarId: cellar.id, deletedAt: null },
    select: { column: true, row: true, depth: true, item: { select: { product: { select: { name: true } } } } },
    orderBy: [{ row: 'asc' }, { column: 'asc' }],
  });
  const outside = placed.filter((slot) => !hasPlace(next, slot));
  if (outside.length === 0) return;
  const details: SlotsOutsideGridDetails = {
    slots: outside.map((slot) => ({ column: slot.column, row: slot.row, name: slot.item.product.name })),
  };
  throw new AppError(409, SLOTS_OUTSIDE_GRID, { details });
}

/** #1008: the parent exists and is not inside this cellar (walked up to the top). */
async function assertParent(tx: PrismaClientOrTx, cellarId: string | null, parentId: string): Promise<void> {
  const seen = new Set<string>(cellarId ? [cellarId] : []);
  for (let next: string | null = parentId; next;) {
    if (seen.has(next)) throw badRequest('CELLAR_NESTING_LOOP');
    seen.add(next);
    const parent: { parentId: string | null } | null = await tx.cellar.findUnique({ where: { id: next }, select: { parentId: true } });
    if (!parent) throw badRequest('CELLAR_NOT_FOUND');
    next = parent.parentId;
  }
}

export class CellarService {
  static async createCellar(userId: string, data: CreateCellarInput) {
    if (data.parentId) await assertParent(prisma, null, data.parentId);
    return prisma.cellar.create({
      data: {
        ...data,
        userId,
      },
    });
  }

  static async listCellars() {
    const cellars = await prisma.cellar.findMany({ orderBy: { createdAt: 'desc' } });
    if (cellars.length === 0) return [];

    const rows = await prisma.inventoryItem.findMany({
      where: { cellarId: { in: cellars.map((c) => c.id) }, ...IN_STOCK_ITEM_FILTER },
      select: CELLAR_STOCK_SELECT,
    });
    const rowsByCellar = new Map<string, CellarStockRow[]>();
    for (const row of rows) {
      if (!row.cellarId) continue;
      const cellarRows = rowsByCellar.get(row.cellarId);
      if (cellarRows) cellarRows.push(row);
      else rowsByCellar.set(row.cellarId, [row]);
    }

    const today = endOfToday();
    return cellars.map((cellar) => ({ ...cellar, stats: cellarStats(rowsByCellar.get(cellar.id) ?? [], today) }));
  }

  static async getCellar(id: string) {
    // #1008: what is stored inside it, to move down the nesting.
    const cellar = await prisma.cellar.findFirst({ where: { id }, include: { children: { select: { id: true, name: true }, orderBy: { name: 'asc' } } } });
    if (!cellar) return null;

    const rows = await prisma.inventoryItem.findMany({
      where: { cellarId: id, ...IN_STOCK_ITEM_FILTER },
      select: CELLAR_STOCK_SELECT,
    });
    return { ...cellar, stats: cellarStats(rows, endOfToday()) };
  }

  static async updateCellar(id: string, data: UpdateCellarInput) {
    // #852: the cellar row locked first, so a copy placed meanwhile (its
    // grid read FOR SHARE, slot.service.ts) is seen by the check, or placed
    // against the new size once this write commits.
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "cellars" WHERE "id" = ${id} FOR UPDATE`;
      const cellar = await tx.cellar.findFirst({ where: { id } });
      if (!cellar) return null;
      await assertNoSlotOutside(tx, cellar, data);
      if (data.parentId) {
        // Two moves at once could each pass the check and close a loop: serialised.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('cellar-nesting'))`;
        await assertParent(tx, id, data.parentId);
      }
      return tx.cellar.update({ where: { id }, data });
    });
  }

  static async deleteCellar(id: string) {
    const cellar = await prisma.cellar.findFirst({ where: { id } });
    if (!cellar) return null;

    // #597: guest shares list their cellars by id, with no foreign key. The
    // deleted cellar leaves them, so a share's list stays the truth. A share
    // left with nothing in scope is revoked: an empty scope means "no filter"
    // to the guest view, and it would show the whole inventory. A count on
    // this cellar loses it through its foreign key (SET NULL) and goes on as
    // a free-label count. The shares touched are returned for the audit entry.
    return prisma.$transaction(async (tx) => {
      const shares = await tx.guestShare.findMany({
        where: { OR: [{ cellarIds: { has: id } }, { writeCellarIds: { has: id } }] },
        select: { id: true, cellarIds: true, writeCellarIds: true, collectionIds: true, revokedAt: true },
      });
      const sharesRevoked: string[] = [];
      for (const share of shares) {
        const cellarIds = share.cellarIds.filter((cellarId) => cellarId !== id);
        const revoke = cellarIds.length === 0 && share.collectionIds.length === 0 && !share.revokedAt;
        if (revoke) sharesRevoked.push(share.id);
        await tx.guestShare.update({
          where: { id: share.id },
          data: {
            cellarIds,
            writeCellarIds: share.writeCellarIds.filter((cellarId) => cellarId !== id),
            ...(revoke ? { revokedAt: new Date() } : {}),
          },
        });
      }
      const deleted = await tx.cellar.delete({ where: { id } });
      return { cellar: deleted, sharesCleaned: shares.map((share) => share.id), sharesRevoked };
    });
  }

  static async getGridData(cellarId: string): Promise<CellarGrid | null> {
    const cellar = await prisma.cellar.findFirst({ where: { id: cellarId } });
    if (!cellar) return null;

    const items = await prisma.inventoryItem.findMany({
      // #573: the map shows what is on the shelves — a finished bottle has
      // given its cells back, and a family without units was never on one.
      where: { cellarId, ...IN_STOCK_ITEM_FILTER },
      select: {
        id: true,
        productId: true,
        ...UNIT_COUNT_SELECT,
        purchasePrice: true,
        purchasedAt: true,
        ...UNIT_SLOTS,
        product: { select: { name: true, producer: true, category: true, color: true, vintage: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    // FEAT-93: a line holds one cell per copy placed (`slots`) and says how
    // many are still unplaced; a group of single cigars takes one cell for
    // the group. Recette #471 (KO 13.2): `units` (bottles, or the cigars of a
    // box), and what tells two lines of the same wine apart in "Assigner"
    // (closed box or opened, price, purchase day).
    return {
      cellar,
      items: items.map(({ id, productId, slots: rawSlots, quantity, isOpened, cigarsPerBox, cigarsLeft, purchasePrice, purchasedAt, product, ...state }) => ({
        id,
        productId,
        ...product,
        quantity: isOpened ? 1 : Math.max(quantity ?? 1, 1),
        units: itemUnits({ quantity, isOpened, cigarsPerBox, cigarsLeft, ...state }),
        isOpened,
        cigarsPerBox,
        cigarsLeft,
        purchasePrice: purchasePrice == null ? null : Number(purchasePrice),
        purchasedAt: purchasedAt ? purchasedAt.toISOString().slice(0, 10) : null,
        slots: servedSlots(rawSlots),
        unplaced: Math.max(
          slotCapacity({ quantity, isOpened, cigarsPerBox, cigarsLeft, ...state }, unitKind(product.category)) - rawSlots.length, 0),
      })),
    };
  }
}
