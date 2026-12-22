'use client';
import React from 'react';
import { SelectItem } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { SingleSelect } from '@/components/ui/SingleSelect';
import { BOTTLE_SIZES, canonicalBottleSize } from '@shared/bottle-sizes';

interface Props {
  value: string;
  onChange: (value: string) => void;
  category: string;
  label: string;
  size?: 'sm' | 'md';
  labelPlacement?: 'inside' | 'outside';
}

/**
 * #1003: a bottle size is picked from the fixed list. A stored text the list
 * does not know stays offered, so editing a bottle never loses it.
 */
export function BottleSizeSelect({ value, onChange, category, label, size = 'sm', labelPlacement }: Props) {
  const { t, i18n } = useTranslation();
  const current = canonicalBottleSize(value);
  const number = new Intl.NumberFormat(i18n.language);
  const shown = (cl: number) => (cl >= 100 ? `${number.format(cl / 100)} L` : `${number.format(cl)} cl`);
  const offered = BOTTLE_SIZES
    .filter((entry) => entry.for === 'both' || entry.for === (category === 'spirit' ? 'spirit' : 'wine'))
    .map((entry) => ({
      key: entry.value,
      text: entry.name ? `${shown(entry.cl)} · ${t(`bottleSizes.${entry.name}`)}` : shown(entry.cl),
    }));
  if (current && !offered.some((option) => option.key === current)) offered.push({ key: current, text: current });

  return (
    <SingleSelect
      label={label}
      variant="bordered"
      size={size}
      labelPlacement={labelPlacement}
      selectedKeys={current ? [current] : []}
      onSelectionChange={(keys) => onChange(String(Array.from(keys as Set<React.Key>)[0] ?? ''))}
    >
      {offered.map((option) => <SelectItem key={option.key}>{option.text}</SelectItem>)}
    </SingleSelect>
  );
}
