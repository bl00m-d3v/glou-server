import { describe, it, expect } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { parseReceiptReply, pdfPages } from '../../src/services/receipt.service';
import { buildPrompt, describeBottle, parseSuggestions } from '../../src/services/sommelier.service';

describe('parseReceiptReply (#1002)', () => {
  it('keeps the wine lines, with prices written either way', () => {
    const data = parseReceiptReply('Here: {"shop":"Cave","date":"2026-12-01","currency":"eur","lines":[{"name":"Margaux","quantity":"2","unitPrice":"12,50","category":"Rouge"},{"quantity":1}]}');
    expect(data).toEqual({
      shop: 'Cave', date: '2026-12-01', currency: 'EUR',
      lines: [{ name: 'Margaux', category: 'wine', quantity: 2, unitPrice: 12.5 }],
    });
  });

  it('drops an impossible date and survives a useless reply', () => {
    expect(parseReceiptReply('{"date":"2026-02-31","lines":[]}').date).toBeUndefined();
    expect(parseReceiptReply('no idea')).toMatchObject({ lines: [] });
  });
});

const hasPoppler = (() => {
  try {
    execFileSync('pdftoppm', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasPoppler)('pdfPages', () => {
  it('refuses a file that is not a readable PDF', async () => {
    const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'glou-test-')), 'bad.pdf');
    await fs.writeFile(file, '%PDF-nothing');
    await expect(pdfPages(file)).rejects.toMatchObject({ code: 'SCAN_PDF_UNREADABLE' });
    await fs.rm(path.dirname(file), { recursive: true });
  });
});

describe('sommelier (#1000)', () => {
  const bottle = { category: 'wine', name: 'Margaux', producer: 'P', purchasePrice: 90, location: 'A1', notes: 'gift', readiness: 'PEAK' } as never;

  it('describes a bottle with the allowed fields only', () => {
    expect(describeBottle(bottle, ['name'])).toEqual({ category: 'wine', name: 'Margaux' });
    expect(Object.keys(describeBottle(bottle, ['name', 'producer', 'maturity']))).not.toContain('purchasePrice');
  });

  it('asks in the member language and only accepts bottles of the list', () => {
    expect(buildPrompt('lamb', ['{}'], 'French')).toContain('in French');
    expect(parseSuggestions('{"suggestions":[{"number":2,"reason":"yes"},{"number":9},{"number":2}]}', ['a', 'b'])).toEqual([{ itemId: 'b', reason: 'yes' }]);
    expect(parseSuggestions('nonsense', ['a'])).toEqual([]);
  });
});
