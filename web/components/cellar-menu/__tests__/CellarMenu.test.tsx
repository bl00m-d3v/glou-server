import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { product, unit } from '@/lib/products/__tests__/factories';
import { bottleValueRange, menuGroups } from '@/lib/cellar-menu/group';
import { CellarMenu } from '../CellarMenu';

const wines = [
  product({ id: 'w', name: 'Talbot', category: 'wine', region: 'Bordeaux', items: [unit({ purchasePrice: 30 })] }),
  product({ id: 's', name: 'Bollinger', category: 'sparkling', region: 'Champagne', items: [unit({ purchasePrice: 40, estimatedValue: 55 })] }),
  product({ id: 'x', name: 'Mystère', category: 'wine', region: 'Terroir Imaginaire', items: [unit()] }),
  product({ id: 'gone', name: 'Bu', category: 'wine', items: [] }),
  product({ id: 'c', name: 'Cohiba', category: 'cigar', items: [unit()] }),
];
vi.mock('@/hooks/useProducts', () => ({ useProducts: () => ({ data: wines, isLoading: false, isError: false }) }));

describe('the printable wine list (#1007)', () => {
  it('lists the wines in stock only, without cigars, grouped with the unknown last', () => {
    const groups = menuGroups(wines, 'country', (key) => key, 'fr');
    expect(groups.map((group) => [group.key, group.wines.map((w) => w.id)])).toEqual([['FR', ['s', 'w']], [null, ['x']]]);
    expect(menuGroups(wines, 'category', (key) => key, 'fr').map((group) => group.key)).toEqual(['sparkling', 'wine']);
  });

  it('takes the estimate before the purchase price', () => {
    expect(bottleValueRange(wines[1])).toEqual([55, 55]);
    expect(bottleValueRange(wines[2])).toBeNull();
  });

  it('hides the prices until asked for', () => {
    render(<CellarMenu />);
    expect(screen.getByText('Talbot', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(/€\s?30|30([,.]00)?\s€/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByText(/€\s?30|30([,.]00)?\s€/)).toBeInTheDocument();
  });
});
