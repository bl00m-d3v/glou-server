import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { BottleRecordList } from '@shared/bottle-record';
import { frenchT } from '@/lib/products/__tests__/i18n';
import { BottleRecords } from '../BottleRecords';

let t: Awaited<ReturnType<typeof frenchT>>;
beforeAll(async () => { t = await frenchT(); });
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => t(key, o), i18n: { language: 'fr' } }) }));

const mutateAsync = vi.fn(async () => {});
let list: BottleRecordList;
vi.mock('@/components/offline/OfflineBlockedButton', () => ({ useOfflineBlocked: () => false }));
vi.mock('@/hooks/useBottleRecords', () => ({ useBottleRecords: () => ({ list, save: { mutate: vi.fn(), mutateAsync, isPending: false } }) }));

const record = (id: string, leftAt: string | null = null) => ({
  id, acquiredAt: '2023-05-01', source: `Cave ${id}`, price: 12, note: null, leftAt, leftReason: leftAt ? 'given' as const : null,
});

beforeEach(() => {
  mutateAsync.mockClear();
  list = { records: [], inStock: 2, unresolved: 0 };
});

describe('bottle records (#1028)', () => {
  it('adds a record, every field optional', () => {
    render(<BottleRecords productId="p1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une fiche' }));
    fireEvent.change(screen.getByLabelText('Provenance'), { target: { value: ' Caviste ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(mutateAsync).toHaveBeenCalledWith({ recordId: undefined, data: { acquiredAt: null, source: 'Caviste', price: null, note: null } });
  });

  it('asks which bottle left when the count no longer covers the records', () => {
    list = { records: [record('a'), record('b')], inStock: 1, unresolved: 1 };
    render(<BottleRecords productId="p1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Laquelle est partie');
    expect(screen.getByRole('button', { name: 'Ajouter une fiche' })).toBeDisabled();
  });

  it('keeps the bottles gone folded away', () => {
    list = { records: [record('a', '2024-01-02')], inStock: 2, unresolved: 0 };
    render(<BottleRecords productId="p1" />);
    expect(screen.queryByText(/Cave a/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bouteille partie (1)' }));
    expect(screen.getByText(/Cave a/)).toBeInTheDocument();
  });
});
