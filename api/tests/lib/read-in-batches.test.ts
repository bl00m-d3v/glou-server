import { describe, it, expect, vi } from 'vitest';
import { readInBatches } from '../../src/lib/read-in-batches';

const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}` }));
const reader = () => vi.fn(async ({ take, cursor, skip }: { take: number; cursor?: { id: string }; skip?: number }) => {
  const from = cursor ? rows.findIndex((row) => row.id === cursor.id) + (skip ?? 0) : 0;
  return rows.slice(from, from + take);
});

describe('readInBatches (FEAT-123)', () => {
  it('reads every row once, batch after batch', async () => {
    const read = reader();
    expect(await readInBatches(read, 100, 5)).toEqual(rows);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('stops at the ceiling', async () => {
    const read = reader();
    expect(await readInBatches(read, 7, 5)).toEqual(rows.slice(0, 7));
    expect(read.mock.calls.map(([page]) => page.take)).toEqual([5, 2]);
  });
});
