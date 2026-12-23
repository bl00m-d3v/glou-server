'use client';
import React, { useState } from 'react';
import { Button, Checkbox, SelectItem, Spinner } from '@heroui/react';
import { BookOpen, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/PageHeader';
import { SingleSelect } from '@/components/ui/SingleSelect';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { useProducts } from '@/hooks/useProducts';
import { formatCurrency } from '@/lib/format';
import { bottleValueRange, menuGroups, type MenuGrouping } from '@/lib/cellar-menu/group';

const GROUPINGS: MenuGrouping[] = ['category', 'country', 'region'];

/** #1007: the printable wine list. Prices are hidden until asked for. */
export function CellarMenu() {
  const { t, i18n } = useTranslation();
  const { data: products, isLoading, isError } = useProducts();
  const [by, setBy] = useState<MenuGrouping>('category');
  const [withPrices, setWithPrices] = useState(false);
  const lang = i18n.language;

  const groupLabel = (key: string) => {
    if (by === 'category') return t(`categories.${key}`);
    if (by === 'country') return new Intl.DisplayNames([lang], { type: 'region' }).of(key) ?? key;
    return key;
  };
  const groups = menuGroups(products ?? [], by, groupLabel, lang);

  const price = (range: [number, number]) =>
    (range[0] === range[1] ? formatCurrency(range[0], lang) : `${formatCurrency(range[0], lang)} - ${formatCurrency(range[1], lang)}`);

  return (
    <div className="max-w-3xl mx-auto px-4 pt-6 pb-24 md:pb-6">
      <PageHeader
        icon={BookOpen}
        title={t('cellarMenu.title')}
        actions={(
          <div className="print:hidden flex flex-wrap items-center gap-3">
            <SingleSelect
              aria-label={t('cellarMenu.groupBy')}
              size="sm"
              variant="bordered"
              className="w-44"
              selectedKeys={[by]}
              onSelectionChange={(keys) => setBy(Array.from(keys as Set<React.Key>)[0] as MenuGrouping)}
            >
              {GROUPINGS.map((grouping) => <SelectItem key={grouping}>{t(`cellarMenu.by.${grouping}`)}</SelectItem>)}
            </SingleSelect>
            <Checkbox className={PHONE_TARGET} isSelected={withPrices} onValueChange={setWithPrices}>{t('cellarMenu.showPrices')}</Checkbox>
            <Button color="primary" size="sm" className={PHONE_TARGET} startContent={<Printer size={16} />} onPress={() => window.print()}>
              {t('cellarMenu.print')}
            </Button>
          </div>
        )}
      />
      {isLoading && <div className="flex justify-center"><Spinner aria-label={t('status.loading')} /></div>}
      {isError && <p role="alert" className="text-center text-danger">{t('cellarMenu.loadError')}</p>}
      {!isLoading && !isError && groups.length === 0 && <p className="text-center text-default-500">{t('cellarMenu.empty')}</p>}

      {groups.map((group) => (
        <section key={group.key ?? ''} className="mb-6">
          <h2 className="text-sm font-bold uppercase tracking-widest border-b border-divider pb-1 mb-2">
            {group.key === null ? t('cellarMenu.other') : groupLabel(group.key)}
          </h2>
          <ul>
            {group.wines.map((wine) => {
              const range = withPrices ? bottleValueRange(wine) : null;
              const details = [wine.producer, wine.appellation ?? wine.region].filter(Boolean).join(', ');
              return (
                <li key={wine.id} className="flex justify-between gap-4 py-1.5 break-inside-avoid">
                  <div className="min-w-0">
                    <span className="font-medium">{wine.name}{wine.vintage ? ` ${wine.vintage}` : ''}</span>
                    {details && <span className="block text-sm text-default-500">{details}</span>}
                  </div>
                  {range && <span className="shrink-0 tabular-nums">{price(range)}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
