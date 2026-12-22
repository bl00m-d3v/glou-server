import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { frenchT } from '@/lib/products/__tests__/i18n';

// FEAT-121 (ux-ui §10.16.4): the readings of a source, in the member's own words.

let t: Awaited<ReturnType<typeof frenchT>>;
beforeAll(async () => { t = await frenchT(); });

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: Record<string, unknown>) => t(key, options), i18n: { language: 'fr' } }),
}));

import { SourceReadingsBlocks } from '../SourceReadingsBlocks';

const origin = { source: 'enrichment', provider: 'vivino', url: 'https://www.vivino.com/w/1' };
// The narrow and plain no-break spaces of the French figures, read as spaces.
const text = (element: HTMLElement) => (element.textContent ?? '').replace(/[  ]/g, ' ');

describe('SourceReadingsBlocks — in French', () => {
  it('FEAT-121-AC7: « Note Vivino 4,2 / 5 · 1 234 avis · lue le … » and « Prix vu sur Vivino 18,00 € · lu le … », with « selon Vivino »', () => {
    render(<SourceReadingsBlocks readings={{
      vivinoRating: 4.2, vivinoRatingCount: 1234, vivinoRatingReadAt: '2026-12-04T10:00:00.000Z',
      seenPrice: 18, seenPriceCurrency: 'EUR', seenPriceReadAt: '2026-12-05T10:00:00.000Z',
      fieldSources: { vivinoRating: origin, seenPrice: origin },
    }} />);
    const block = screen.getByTestId('on-vivino');
    expect(text(block)).toContain('Note Vivino 4,2 / 5 · 1 234 avis · lue le 4 décembre 2026');
    expect(text(block)).toContain('Prix vu sur Vivino 18,00 € · lu le 5 décembre 2026');
    const mention = within(block).getByTestId('field-source-enrichment-vivino');
    expect(mention).toHaveTextContent('selon Vivino');
    expect(mention).toHaveAttribute('href', origin.url);
  });

  it('FEAT-121-AC14: « Goût selon Vivino » carries « selon Vivino » as a link to the page, and its reading date', () => {
    render(<SourceReadingsBlocks readings={{
      category: 'wine',
      vivinoTaste: { structure: { intensity: 0.7 }, flavorGroups: ['oak'] },
      vivinoTasteReadAt: '2026-12-04T10:00:00.000Z', fieldSources: { vivinoTaste: origin },
    }} />);
    const block = screen.getByTestId('vivino-taste');
    expect(within(block).getByRole('heading', { name: 'Goût selon Vivino' })).toBeInTheDocument();
    expect(text(block)).toContain('Corps : plutôt puissant');
    expect(text(block)).toContain('Boisé');
    const mention = within(block).getByTestId('field-source-enrichment-vivino');
    expect(mention).toHaveTextContent('selon Vivino');
    expect(mention).toHaveAttribute('href', origin.url);
    expect(text(block)).toContain('lu le 4 décembre 2026');
  });
});

describe('FEAT-122-AC2: a price read from a pasted link is never under Vivino (#1115)', () => {
  const link = { source: 'enrichment', provider: 'link', url: 'https://shop.example.com/wine/1' };
  const readings = {
    vivinoRating: 4.2, vivinoRatingCount: 1234, vivinoRatingReadAt: '2026-12-04T10:00:00.000Z',
    seenPrice: 18, seenPriceCurrency: 'EUR', seenPriceReadAt: '2026-12-05T10:00:00.000Z',
    fieldSources: { vivinoRating: origin, seenPrice: link },
  };

  it('shows it in its own block, each reading with the mention of its own page', () => {
    render(<SourceReadingsBlocks readings={readings} />);
    const vivino = screen.getByTestId('on-vivino');
    const price = screen.getByTestId('price-seen');
    expect(text(vivino)).not.toContain('18,00 €');
    expect(within(vivino).getByRole('link')).toHaveAttribute('href', origin.url);
    expect(within(price).getByRole('heading', { name: 'Prix vu' })).toBeInTheDocument();
    expect(text(price)).toContain('18,00 € · lu le 5 décembre 2026');
    expect(text(price)).not.toContain('Vivino');
    expect(price.getAttribute('aria-label')).not.toContain('Vivino');
    expect(within(price).getByRole('link')).toHaveAttribute('href', link.url);
  });

  it('has no Vivino block at all when the price is the only reading', () => {
    render(<SourceReadingsBlocks readings={{ ...readings, vivinoRating: null }} />);
    expect(screen.queryByTestId('on-vivino')).toBeNull();
    expect(screen.getByTestId('price-seen')).toBeInTheDocument();
  });
});
