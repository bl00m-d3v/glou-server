import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import { BOTTLE_SIZE_ALIASES, bottleEquivalents, canonicalBottleSize } from '../../../shared/bottle-sizes';

describe('bottle sizes (#1003)', () => {
  it('writes every known form the same way', () => {
    for (const text of ['75cl', ' 75 CL ', '750 ml', '0,75 L', 'Bouteille']) expect(canonicalBottleSize(text), text).toBe('75cl');
    expect(canonicalBottleSize('Magnum')).toBe('1.5L');
    expect(canonicalBottleSize('1,50 l')).toBe('1.5L');
    expect(canonicalBottleSize('37,5 cl')).toBe('37.5cl');
  });

  it('leaves an unknown or ambiguous text as written', () => {
    for (const text of ['Jéroboam', 'grande bouteille', '44cl']) expect(canonicalBottleSize(text), text).toBe(text);
  });

  it('counts a size in 75 cl bottles', () => {
    expect(bottleEquivalents('magnum')).toBe(2);
    expect(bottleEquivalents('44cl')).toBeNull();
  });

  it('converts the stored sizes with the same forms in the migration', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../../prisma/migrations/20261222230000_canonical_bottle_sizes/migration.sql'), 'utf8');
    for (const [form, value] of BOTTLE_SIZE_ALIASES) expect(sql, form).toContain(`('${form}', '${value}')`);
  });
});
