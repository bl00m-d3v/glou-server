'use client';
import { useTranslation } from 'react-i18next';
import { PURCHASE_CURRENCIES, REFERENCE_CURRENCY, type PurchaseCurrency } from '@shared/currency';

/**
 * #1004: the currency a price is typed in, as the suffix of its field. A
 * native select: thirty codes, searchable by typing, the phone's own picker.
 */
export function CurrencySelect({ value, onChange }: { value: PurchaseCurrency | undefined; onChange: (value: PurchaseCurrency) => void }) {
  const { t } = useTranslation();
  return (
    <select
      data-testid="currency-select"
      aria-label={t('inventory.fields.currency')}
      className="bg-transparent text-xs text-foreground-500 outline-none focus-visible:ring-2 ring-focus rounded"
      value={value ?? REFERENCE_CURRENCY}
      onChange={(event) => onChange(event.target.value as PurchaseCurrency)}
    >
      {PURCHASE_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
    </select>
  );
}
