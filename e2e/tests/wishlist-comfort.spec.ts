import { test, expect, type APIResponse } from '@playwright/test';

/** FEAT-124: the wish form proposes what is already known, and a wine keeps where it is bought again. */

const stamp = () => `${Date.now()}-${Math.round(Math.random() * 1e4)}`;

async function okData<T>(res: APIResponse): Promise<T> {
  expect(res.ok(), `${res.url()} → ${res.status()} ${await res.text()}`).toBe(true);
  return (await res.json()).data as T;
}

test('FEAT-124-AC1 the wish name proposes a wine of the cellar and fills the form; AC4 its restock link is kept', async ({ page }) => {
  const api = page.request;
  const name = `E2E 124 Cornas ${stamp()}`;
  const unit = await okData<{ productId: string }>(await api.post('/api/inventory', {
    data: { category: 'wine', name, producer: 'Domaine 124', vintage: 2019, quantity: 1 },
  }));
  try {
    await page.goto('/wishlist-budget');
    await page.getByTestId('wishlist-create-button').click();
    await page.getByTestId('wishlist-name-input').fill(name);
    await page.getByRole('option', { name: new RegExp(name) }).click();
    await expect(page.getByTestId('wishlist-producer-input')).toHaveValue('Domaine 124');
    await page.getByTestId('wishlist-form-submit').click();
    await expect(page.getByText(name)).toBeVisible();

    await page.goto(`/bottles?scan=${encodeURIComponent(unit.productId)}`);
    const restock = page.getByTestId('restock-link');
    await restock.getByRole('button', { name: 'Ajouter un lien de rachat' }).click();
    await restock.getByRole('textbox').fill('https://shop.example/cornas');
    await restock.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(restock.getByRole('link', { name: 'Racheter' })).toHaveAttribute('href', 'https://shop.example/cornas');
    // Read again from the server (the deep link is consumed, a reload would close the drawer).
    await page.goto(`/bottles?scan=${encodeURIComponent(unit.productId)}`);
    await expect(restock.getByRole('link', { name: 'Racheter' })).toHaveAttribute('target', '_blank');
  } finally {
    const wishes = await okData<Array<{ id: string; name: string }>>(await api.get('/api/wishlist/items'));
    for (const wish of wishes.filter((w) => w.name === name)) await api.delete(`/api/wishlist/items/${wish.id}`);
    await api.delete(`/api/products/${unit.productId}`);
  }
});
