import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { MONEY_KEYS, viewerMayRequest, withoutMoney } from '../src/lib/viewer';

describe('what a read-only member may ask (#1012)', () => {
  it.each([
    ['POST', '/api/inventory'], ['PATCH', '/api/products/abc'], ['DELETE', '/api/cellars/abc'],
    ['POST', '/API/Inventory/'], ['POST', '/api/tastings'], ['POST', '/api/shares'],
    ['POST', '/api/import/csv/confirm'], ['PUT', '/api/consumption-plan/goal'],
    ['GET', '/api/inventory/export.csv'], ['GET', '/api/Inventory/Export.csv/'],
    ['GET', '/api/shares'], ['GET', '/api/wishlist/budget-envelopes/abc/progress?x=1'],
  ])('refuses %s %s', (method, url) => {
    expect(viewerMayRequest(method, url)).toBe(false);
  });

  it.each([
    ['GET', '/api/inventory'], ['GET', '/api/products/abc'], ['GET', '/api/analytics'],
    ['PATCH', '/api/user/password'], ['POST', '/api/auth/logout'],
  ])('allows %s %s', (method, url) => {
    expect(viewerMayRequest(method, url)).toBe(true);
  });
});

describe('money taken out of a viewer\'s answers', () => {
  it('nulls every money value, however deep, and drops the history of a price', () => {
    const answer = {
      data: [{ name: 'Chinon', purchasePrice: 12, items: [{ estimatedValue: 20, bottledAt: new Date('2026-01-02T00:00:00Z') }] }],
      history: [{ changes: [{ field: 'purchasePrice', from: 1, to: 2 }, { field: 'region', from: 'a', to: 'b' }] }],
    };
    expect(withoutMoney(answer)).toEqual({
      data: [{ name: 'Chinon', purchasePrice: null, items: [{ estimatedValue: null, bottledAt: '2026-01-02T00:00:00.000Z' }] }],
      history: [{ changes: [{ field: 'region', from: 'a', to: 'b' }] }],
    });
  });

  it('knows every money column of the database', () => {
    const schema = readFileSync(path.join(__dirname, '../prisma/schema.prisma'), 'utf8');
    const columns = [...schema.matchAll(/^\s+(\w+)\s+Decimal\??\s/gm)].map((match) => match[1]);
    expect(columns.length).toBeGreaterThan(5);
    expect(columns.filter((column) => !MONEY_KEYS.has(column))).toEqual([]);
  });
});
