import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { frenchT } from '@/lib/products/__tests__/i18n';
import type { ScannedBottle } from '@shared/bottle-record';
import { ScannedBottleView } from '../ScannedBottlePage';

let t: Awaited<ReturnType<typeof frenchT>>;
beforeAll(async () => { t = await frenchT(); });
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => t(key, o), i18n: { language: 'fr' } }) }));
vi.mock('@/components/ui/MainLayout', () => ({ MainLayout: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const client = vi.hoisted(() => ({ record: vi.fn(), bulk: vi.fn(async () => ({})), updateRecord: vi.fn(async () => {}) }));
vi.mock('@/lib/products/client', () => ({ productsClient: client }));

const scanned = (leftAt: string | null): ScannedBottle => ({
  record: { id: 'r1', acquiredAt: null, source: 'Caviste', price: null, note: null, leftAt, leftReason: leftAt ? 'consumed' : null },
  product: { id: 'p1', name: 'Talbot', producer: 'Château Talbot', vintage: 2018 },
  inStock: 2,
});
const draw = () => render(<QueryClientProvider client={new QueryClient()}><ScannedBottleView recordId="r1" /></QueryClientProvider>);

beforeEach(() => vi.clearAllMocks());

describe('a scanned label (#1030)', () => {
  it('takes one bottle of the wine out, then marks this one drunk', async () => {
    client.record.mockResolvedValue(scanned(null));
    draw();
    fireEvent.click(await screen.findByRole('button', { name: 'Je la bois' }));
    await vi.waitFor(() => expect(client.updateRecord).toHaveBeenCalledWith('r1', { leftReason: 'consumed' }));
    expect(client.bulk).toHaveBeenCalledWith({ action: 'drink', items: [{ productId: 'p1', count: 1 }] }, expect.any(String));
  });

  it('offers nothing for a bottle already gone', async () => {
    client.record.mockResolvedValue(scanned('2026-01-01'));
    draw();
    expect(await screen.findByRole('status')).toHaveTextContent('plus en cave');
    expect(screen.queryByRole('button', { name: 'Je la bois' })).toBeNull();
  });
});
