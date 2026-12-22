// #1003: the fixed list of bottle sizes, shared by api/ and web/. Import only from shared/.

export interface BottleSize {
  /** As stored in `bottleSize`. */
  value: string;
  cl: number;
  /** Which lists offer it. */
  for: 'wine' | 'spirit' | 'both';
  /** The bottle's name, as a key of `bottleSizes.*` in the locales; absent for a plain size. */
  name?: string;
  /** Other ways it is written, lower case without spaces; the numbers (cl, ml, L) are added below. */
  words?: readonly string[];
}

export const BOTTLE_SIZES: readonly BottleSize[] = [
  { value: '5cl', cl: 5, for: 'spirit' },
  { value: '20cl', cl: 20, for: 'wine', name: 'piccolo', words: ['piccolo'] },
  { value: '35cl', cl: 35, for: 'spirit' },
  { value: '37.5cl', cl: 37.5, for: 'wine', name: 'fillette', words: ['fillette', 'demi', 'demie', 'demi-bouteille', 'demibouteille'] },
  { value: '62cl', cl: 62, for: 'wine', name: 'clavelin', words: ['clavelin'] },
  { value: '70cl', cl: 70, for: 'spirit' },
  { value: '75cl', cl: 75, for: 'both', name: 'bottle', words: ['bouteille', 'bottle'] },
  { value: '1L', cl: 100, for: 'spirit' },
  { value: '1.5L', cl: 150, for: 'wine', name: 'magnum', words: ['magnum'] },
  // "Jéroboam" alone is 3 L in Champagne and 5 L in Bordeaux: left as written.
  { value: '3L', cl: 300, for: 'wine', name: 'jeroboam' },
  { value: '4.5L', cl: 450, for: 'wine', name: 'rehoboam', words: ['rehoboam', 'réhoboam'] },
  { value: '5L', cl: 500, for: 'wine', name: 'jeroboamBordeaux' },
  { value: '6L', cl: 600, for: 'wine', name: 'mathusalem', words: ['mathusalem', 'methuselah', 'imperiale', 'impériale'] },
  { value: '9L', cl: 900, for: 'wine', name: 'salmanazar', words: ['salmanazar'] },
  { value: '12L', cl: 1200, for: 'wine', name: 'balthazar', words: ['balthazar'] },
  { value: '15L', cl: 1500, for: 'wine', name: 'nebuchadnezzar', words: ['nabuchodonosor', 'nebuchadnezzar'] },
];

const key = (text: string) => text.toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');

/** Every written form (as `key` makes it) and the size it means. */
export const BOTTLE_SIZE_ALIASES: ReadonlyMap<string, string> = new Map(BOTTLE_SIZES.flatMap((size) =>
  [...(size.words ?? []), `${size.cl}cl`, `${size.cl * 10}ml`, `${size.cl / 100}l`, ...(size.cl % 100 === 50 ? [`${size.cl / 100}0l`] : []), ...(size.cl < 100 ? [`0.${String(size.cl).replace('.', '').padStart(2, '0')}l`] : [])]
    .map((alias) => [alias, size.value] as const)));

/** A typed size as the list writes it; a text the list does not know, trimmed only. */
export function canonicalBottleSize(text: string): string {
  return BOTTLE_SIZE_ALIASES.get(key(text)) ?? text.trim();
}

/** How many 75 cl bottles a size holds; null when the list does not know it. */
export function bottleEquivalents(text: string): number | null {
  const size = BOTTLE_SIZES.find((entry) => entry.value === canonicalBottleSize(text));
  return size ? size.cl / 75 : null;
}
