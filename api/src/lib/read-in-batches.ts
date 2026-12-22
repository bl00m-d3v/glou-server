/**
 * #1087: a list of thousands of rows cannot be read by one `findMany` with
 * relations: Prisma then sends one parameter per row (two for a composite key)
 * and PostgreSQL refuses past 32,767 (P2029). Read by batches instead, with an
 * id cursor, so `orderBy` must end with `id`.
 */
export const READ_BATCH_SIZE = 5000;

export async function readInBatches<T extends { id: string }>(
  read: (page: { take: number; cursor?: { id: string }; skip?: number }) => Promise<T[]>,
  max: number,
  size: number = READ_BATCH_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | undefined;
  while (rows.length < max) {
    const take = Math.min(size, max - rows.length);
    const batch = await read({ take, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    for (const row of batch) rows.push(row);
    if (batch.length < take) break;
    cursor = batch[batch.length - 1].id;
  }
  return rows;
}
