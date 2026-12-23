// #1005: how an open bottle is kept, and how long it then keeps. Import only from shared/.

export const PRESERVATION_METHODS = ['recork', 'vacuum', 'stopper', 'inertGas', 'coravin'] as const;
export type PreservationMethod = (typeof PRESERVATION_METHODS)[number];

/** Days an open bottle of wine keeps, by method (rules of thumb, not a promise). */
export const PRESERVATION_DAYS: Record<PreservationMethod, number> = {
  recork: 3,
  vacuum: 5,
  stopper: 3,
  inertGas: 10,
  coravin: 60,
};

export const POUR_PRESETS_ML = [100, 125, 150] as const;
export const POUR_MAX_ML = 3000;

/** Only wines go off in days: an open spirit keeps for months. */
export const spoilsOnceOpen = (category: string) => category === 'wine' || category === 'sparkling';

/**
 * The day an open bottle should be finished by: counted from the last time it
 * was opened or served. No method recorded counts as re-corked.
 */
export function finishBy(openedAt: Date | string | null, lastPouredAt: Date | string | null, method: PreservationMethod | null): Date | null {
  const times = [openedAt, lastPouredAt].filter((value) => value != null).map((value) => new Date(value!).getTime());
  if (times.length === 0) return null;
  return new Date(Math.max(...times) + PRESERVATION_DAYS[method ?? 'recork'] * 86_400_000);
}

export interface PourView {
  id: string;
  volumeMl: number;
  pouredAt: string;
}

export interface OpenBottleView {
  preservation: PreservationMethod | null;
  pours: PourView[];
}
