import { glouKey, safeReadStorage, safeWriteStorage } from '@/lib/safe-storage';

// #1029: the wines ticked in the list, handed to the labels page. Kept out of the
// address: "select all" can name hundreds of wines.
const KEY = glouKey('label-selection');

export function writeLabelSelection(ids: Iterable<string>): void {
  safeWriteStorage('session', KEY, JSON.stringify([...ids]));
}

export function readLabelSelection(): string[] {
  try {
    const parsed: unknown = JSON.parse(safeReadStorage('session', KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}
