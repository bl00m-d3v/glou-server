import { test, expect } from '@playwright/test';

// #1028: a record per bottle, never beyond the number of bottles in the cellar.
test('bottle records follow the number of bottles, whatever takes them out', async ({ page }) => {
  const headers = { origin: new URL(test.info().project.use.baseURL!).origin };
  const api = page.request;
  const created = await api.post('/api/inventory', { headers, data: { category: 'wine', name: `E2E Fiches ${Date.now()}`, producer: 'E2E Domaine', quantity: 2 } });
  expect(created.ok(), await created.text()).toBe(true);
  const { data: item } = await created.json();
  const base = `/api/products/${item.productId}`;
  try {
    const add = (source: string) => api.post(`${base}/records`, { headers, data: { source } });
    const first = await (await add('Caviste')).json();
    expect((await add('Cadeau')).status()).toBe(201);
    expect((await add('En trop')).status()).toBe(409);

    // One bottle leaves through the ordinary number correction.
    const lowered = await api.patch(`/api/inventory/${item.id}`, { headers, data: { quantity: 1 } });
    expect(lowered.ok(), await lowered.text()).toBe(true);
    expect((await (await api.get(`${base}/records`)).json()).data).toMatchObject({ inStock: 1, unresolved: 1 });

    const left = await api.patch(`/api/products/records/${first.data.id}`, { headers, data: { leftReason: 'given' } });
    expect((await left.json()).data.leftReason).toBe('given');
    expect((await (await api.get(`${base}/records`)).json()).data).toMatchObject({ inStock: 1, unresolved: 0 });
    expect((await api.patch(`/api/products/records/${first.data.id}`, { headers, data: { leftReason: null } })).status()).toBe(409);

    await page.goto(`/bottles?q=${encodeURIComponent(item.product?.name ?? 'E2E Fiches')}`);
    await page.getByText(/E2E Fiches/).first().click();
    await expect(page.getByTestId('bottle-records')).toContainText('Cadeau');
  } finally {
    await api.delete(base, { headers }).catch(() => {});
  }
});

// #1029, #1030: print a label, open what it names, drink that bottle.
test('a label opens its bottle and takes it out of the cellar', async ({ page }) => {
  const headers = { origin: new URL(test.info().project.use.baseURL!).origin };
  const api = page.request;
  const created = await api.post('/api/inventory', { headers, data: { category: 'wine', name: `E2E Etiquette ${Date.now()}`, producer: 'E2E Domaine', quantity: 2 } });
  const { data: item } = await created.json();
  const base = `/api/products/${item.productId}`;
  try {
    await page.goto(`/bottle-labels?product=${item.productId}`);
    await page.getByRole('button', { name: 'Créer les fiches manquantes' }).click();
    await expect(page.getByTestId('bottle-label')).toHaveCount(2);

    const { data } = await (await api.get(`${base}/records`)).json();
    await page.goto(`/bottle/${data.records[0].id}`);
    await page.getByRole('button', { name: 'Je la bois' }).click();
    await expect(page.getByText('Bue. Santé !')).toBeVisible();
    expect((await (await api.get(`${base}/records`)).json()).data).toMatchObject({ inStock: 1, unresolved: 0 });
  } finally {
    await api.delete(base, { headers }).catch(() => {});
  }
});
