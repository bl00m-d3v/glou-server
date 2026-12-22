import { test, expect, type APIRequestContext } from '@playwright/test';

/**
 * FEAT-123 (#1086, #1087): one file above the former 500 rows gives more wines
 * than the former list cap of 2,000; all of them are listed, searched and read
 * on a slowed processor, the oldest one included.
 *
 * Named to run last: it writes thousands of wines in the shared instance.
 */

const WINES = 2100;
/** The list, on a processor slowed 4 times (a mid-range phone), from navigation to the count. */
const LIST_BUDGET_MS = 20_000;

async function removeWines(api: APIRequestContext, stamp: string) {
  const res = await api.get('/api/products');
  const ids = ((await res.json()).data as Array<{ id: string; name: string }>)
    .filter((wine) => wine.name.includes(stamp)).map((wine) => wine.id);
  for (let i = 0; i < ids.length; i += 20) {
    await Promise.all(ids.slice(i, i + 20).map((id) => api.delete(`/api/products/${id}`)));
  }
}

test('FEAT-123 a cellar of more than 2,000 wines is imported from one file and shown whole', async ({ page, browserName }) => {
  test.setTimeout(240_000);
  const api = page.request;
  const stamp = `L${Date.now()}`;
  try {
    const csv = ['name,producer,category,vintage,quantity',
      ...Array.from({ length: WINES }, (_, i) => `${stamp} Cuvee ${i},Domaine ${i % 50},wine,2015,1`)].join('\n');
    const preview = await api.post('/api/import/csv/preview', {
      multipart: { file: { name: 'cave.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf-8') } },
    });
    const { valid } = (await preview.json()).data as { valid: unknown[] };
    expect(valid).toHaveLength(WINES);
    const confirm = await api.post('/api/import/csv/confirm', { data: { rows: valid, cellarId: null }, timeout: 120_000 });
    expect(confirm.status(), await confirm.text()).toBe(201);

    const list = await (await api.get('/api/products')).json();
    expect(list.truncated).toBe(false);
    expect((list.data as Array<{ name: string }>).filter((wine) => wine.name.startsWith(stamp))).toHaveLength(WINES);

    if (browserName === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    const started = Date.now();
    await page.goto('/bottles?category=wine');
    await expect(page.getByText(new RegExp(`${stamp} Cuvee`)).first()).toBeVisible({ timeout: LIST_BUDGET_MS });
    expect(Date.now() - started).toBeLessThan(LIST_BUDGET_MS);
    // The first row of the file is the oldest wine: the first one a cap would cut.
    await page.getByRole('combobox', { name: /Rechercher/ }).fill(`${stamp} Cuvee 0`);
    await expect(page.getByText(`${stamp} Cuvee 0`, { exact: true }).first()).toBeVisible();
  } finally {
    await removeWines(api, stamp);
  }
});
