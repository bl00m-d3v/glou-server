import { prisma } from '../lib/prisma';
import { escapeHtml } from '../lib/html';
import { notificationService } from './notification.service';
import { IN_STOCK_ITEM_FILTER } from '../lib/finished-item';
import { DRINKING_WINDOW_CATEGORIES } from '../../../shared/inventory';
import { finishBy, spoilsOnceOpen, type PreservationMethod } from '../../../shared/preservation';
import { itemUnits, unitKind } from '../../../shared/units';
import type { NotificationCategory } from '../../../shared/notifications';

// #1006: the notices of the daily run beyond the drinking window opening
// (alert.service.ts). One message per member and per kind, never one per bottle.

const LISTED = 10;

type Wine = { name: string; producer: string; vintage: number | null };
const labelOf = (wine: Wine) => `${wine.name} — ${wine.producer}${wine.vintage ? ` (${wine.vintage})` : ''}`;

function listed(wines: readonly Wine[], isEn: boolean): string {
  const others = wines.length - LISTED;
  return `<ul>${wines.slice(0, LISTED).map((wine) => `<li>${escapeHtml(labelOf(wine))}</li>`).join('')}</ul>`
    + (others > 0 ? `<p>${isEn ? `+ ${others} more.` : `+ ${others} autre${others > 1 ? 's' : ''}.`}</p>` : '');
}

/** One message to every active member, in their language. */
async function tellMembers(category: NotificationCategory, url: string, write: (isEn: boolean) => { subject: string; htmlBody: string }) {
  const users = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, language: true, notifLanguage: true } });
  await Promise.all(users.map((user) =>
    notificationService.send({ userId: user.id, category, url, ...write((user.notifLanguage ?? user.language) === 'EN') })));
}

export const remindersService = {
  /** "Drink it now": the last year of a wine's window, said once that year. */
  async drinkNow(now = new Date()): Promise<number> {
    const year = now.getFullYear();
    const wines = await prisma.product.findMany({
      where: {
        deletedAt: null, alertsPaused: false, category: { in: [...DRINKING_WINDOW_CATEGORIES] },
        items: { some: IN_STOCK_ITEM_FILTER },
        AND: [
          { OR: [{ peakMaturityTo: year }, { peakMaturityTo: null, peakMaturityFrom: year }] },
          { OR: [{ drinkNowYear: null }, { drinkNowYear: { not: year } }] },
        ],
      },
      select: { id: true, name: true, producer: true, vintage: true },
    });
    if (wines.length === 0) return 0;
    // In SQL: a maintenance pass must not move `updatedAt`.
    for (const wine of wines) await prisma.$executeRaw`UPDATE "products" SET "drinkNowYear" = ${year} WHERE "id" = ${wine.id}`;
    await tellMembers('drink_now', '/bottles?filter=alerts', (isEn) => ({
      subject: wines.length === 1
        ? (isEn ? `Drink ${labelOf(wines[0])} this year` : `À boire cette année : ${labelOf(wines[0])}`)
        : (isEn ? `${wines.length} wines to drink this year` : `${wines.length} vins à boire cette année`),
      htmlBody: `<p>${isEn ? 'Their drinking window ends this year:' : 'Leur fenêtre de dégustation se termine cette année :'}</p>${listed(wines, isEn)}`,
    }));
    return wines.length;
  },

  /** Open wines past the day their preservation method gives them, said once until served again. */
  async openBottles(now = new Date()): Promise<number> {
    const open = await prisma.inventoryItem.findMany({
      where: { ...IN_STOCK_ITEM_FILTER, isOpened: true, openReminderSentAt: null, openedAt: { not: null } },
      select: {
        id: true, openedAt: true, preservation: true,
        product: { select: { name: true, producer: true, vintage: true, category: true } },
        pours: { select: { pouredAt: true }, orderBy: { pouredAt: 'desc' }, take: 1 },
      },
    });
    const due = open.filter((item) => {
      if (!spoilsOnceOpen(item.product.category)) return false;
      const limit = finishBy(item.openedAt, item.pours[0]?.pouredAt ?? null, item.preservation as PreservationMethod | null);
      return limit !== null && limit <= now;
    });
    if (due.length === 0) return 0;
    // In SQL: a maintenance pass must not move `updatedAt` (offline edits compare it).
    for (const item of due) await prisma.$executeRaw`UPDATE "bottles" SET "openReminderSentAt" = ${now} WHERE "id" = ${item.id}`;
    const wines = due.map((item) => item.product);
    await tellMembers('opened', '/bottles', (isEn) => ({
      subject: due.length === 1
        ? (isEn ? `Open bottle to finish: ${labelOf(wines[0])}` : `Bouteille ouverte à finir : ${labelOf(wines[0])}`)
        : (isEn ? `${due.length} open bottles to finish` : `${due.length} bouteilles ouvertes à finir`),
      htmlBody: `<p>${isEn ? 'These open bottles should be finished:' : 'Ces bouteilles ouvertes sont à finir :'}</p>${listed(wines, isEn)}`,
    }));
    return due.length;
  },

  /** The week in figures; nothing is sent about an empty week. */
  async weeklyDigest(now = new Date()): Promise<boolean> {
    const since = new Date(now.getTime() - 7 * 86_400_000);
    const year = now.getFullYear();
    const [moves, open, ending] = await Promise.all([
      prisma.stockMovement.groupBy({ by: ['kind'], where: { createdAt: { gte: since }, kind: { in: ['ADDED', 'CONSUMED'] } }, _sum: { count: true } }),
      prisma.inventoryItem.findMany({
        where: { ...IN_STOCK_ITEM_FILTER, isOpened: true },
        select: { quantity: true, isOpened: true, fillLevel: true, cigarsPerBox: true, cigarsLeft: true, writtenOffAt: true, product: { select: { category: true } } },
      }),
      prisma.product.count({
        where: { deletedAt: null, category: { in: [...DRINKING_WINDOW_CATEGORIES] }, peakMaturityTo: year, items: { some: IN_STOCK_ITEM_FILTER } },
      }),
    ]);
    const total = (kind: 'ADDED' | 'CONSUMED') => moves.find((move) => move.kind === kind)?._sum.count ?? 0;
    const added = total('ADDED');
    const consumed = total('CONSUMED');
    const openBottles = open.filter((item) => unitKind(item.product.category) === 'bottle').reduce((sum, item) => sum + itemUnits(item), 0);
    if (added + consumed + openBottles + ending === 0) return false;
    await tellMembers('digest', '/', (isEn) => ({
      subject: isEn ? 'Your cellar this week' : 'Ta cave cette semaine',
      htmlBody: '<ul>' + (isEn
        ? [`${added} added`, `${consumed} consumed`, `${openBottles} open bottle(s)`, `${ending} wine(s) to drink this year`]
        : [`${added} ajoutée(s)`, `${consumed} consommée(s)`, `${openBottles} bouteille(s) ouverte(s)`, `${ending} vin(s) à boire cette année`]
      ).map((line) => `<li>${line}</li>`).join('') + '</ul>',
    }));
    return true;
  },
};
