import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prisma', () => ({ prisma: { exchangeRate: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() } } }));

import { fxService } from '../../src/services/fx.service';

afterEach(() => vi.unstubAllGlobals());

describe('exchange rates (#1004)', () => {
  it('asks the ECB for the days up to the purchase day', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, text: async () => 'TIME_PERIOD,OBS_VALUE\n2026-01-02,1.25\n' });
    vi.stubGlobal('fetch', fetch);
    expect(await fxService.toEuros(50, 'USD', '2026-01-04')).toBe(40);
    expect(fetch.mock.calls[0][0]).toBe('https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=2025-12-25&endPeriod=2026-01-04&format=csvdata');
  });

  it('calls nothing for a code that is not on the list', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(fxService.rate('USD/../x', '2026-01-04')).rejects.toMatchObject({ status: 502 });
    expect(fetch).not.toHaveBeenCalled();
  });
});
