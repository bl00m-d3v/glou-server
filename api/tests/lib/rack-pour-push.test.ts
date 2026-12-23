import { describe, expect, it } from 'vitest';
import { hasPlace, placeCount } from '../../../shared/cellar-layout';
import { finishBy } from '../../../shared/preservation';
import { itemValue } from '../../../shared/units';
import { isPushEndpoint } from '../../src/services/push.service';

describe('rack shape (#1008)', () => {
  const rack = { columns: 3, rows: 2, depth: 2, disabledSlots: ['1:1', '9:9'] };

  it('has no place in a hole, past the grid or past the depth', () => {
    expect(hasPlace(rack, { column: 2, row: 1, depth: 2 })).toBe(true);
    expect(hasPlace(rack, { column: 1, row: 1 })).toBe(false);
    expect(hasPlace(rack, { column: 4, row: 1 })).toBe(false);
    expect(hasPlace({ ...rack, depth: 1 }, { column: 2, row: 1, depth: 2 })).toBe(false);
  });

  it('counts the places, holes outside the grid ignored', () => {
    expect(placeCount(rack)).toBe(10);
  });
});

describe('finishing an open bottle (#1005)', () => {
  it('counts from the last glass, as re-corked when nothing is said', () => {
    expect(finishBy('2026-01-01T00:00:00Z', '2026-01-03T00:00:00Z', null)?.toISOString()).toBe('2026-01-06T00:00:00.000Z');
    expect(finishBy(null, null, 'vacuum')).toBeNull();
  });
});

describe('push endpoints (#1006)', () => {
  it('accepts the browsers\' push services only, so the server never calls an address a member chose', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    for (const endpoint of [
      'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://192.168.1.1/x',
      'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'not an address',
    ]) expect(isPushEndpoint(endpoint), endpoint).toBe(false);
  });
});

describe('value of a copy (#1004)', () => {
  const unit = { quantity: 1, isOpened: false, fillLevel: null, cigarsPerBox: null, cigarsLeft: null, writtenOffAt: null, estimatedValue: null, purchasePrice: null, observedPrice: 15 };

  it('takes the price paid over the price seen, the estimate over both', () => {
    expect(itemValue({ ...unit, purchasePrice: 10 })).toBe(10);
    expect(itemValue({ ...unit, purchasePrice: 10, estimatedValue: 30 })).toBe(30);
    expect(itemValue(unit)).toBe(15);
  });
});
