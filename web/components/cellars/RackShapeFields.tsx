'use client';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Input, SelectItem } from '@heroui/react';
import { cellName, LABEL_MAX_LENGTH } from '@shared/cellar-layout';
import { SingleSelect } from '@/components/ui/SingleSelect';

export interface RackShape {
  /** As typed: names separated by commas. */
  columnLabels: string;
  rowLabels: string;
  disabledSlots: string[];
  depth: number;
}

export const EMPTY_RACK: RackShape = { columnLabels: '', rowLabels: '', disabledSlots: [], depth: 1 };

/** "A, B, C" as the list the API takes: positions kept, trailing blanks dropped. */
export function labelList(text: string): string[] {
  const names = text.split(',').map((name) => name.trim().slice(0, LABEL_MAX_LENGTH)).slice(0, 30);
  while (names.length > 0 && names[names.length - 1] === '') names.pop();
  return names;
}

/** #1008: names, depth and the cells that do not exist, of a rack of `columns` × `rows`. */
export function RackShapeFields({ value, columns, rows, onChange }: {
  value: RackShape;
  columns: number | null;
  rows: number | null;
  onChange: (value: RackShape) => void;
}) {
  const { t } = useTranslation();
  const set = (patch: Partial<RackShape>) => onChange({ ...value, ...patch });
  const off = new Set(value.disabledSlots);
  const toggle = (name: string) => set({ disabledSlots: off.has(name) ? value.disabledSlots.filter((other) => other !== name) : [...value.disabledSlots, name] });
  const drawable = columns != null && rows != null && columns >= 1 && rows >= 1 && columns <= 30 && rows <= 30;

  return (
    <div className="flex flex-col gap-3">
      <Input label={t('cellars.rack.columnLabels')} placeholder={t('cellars.rack.columnPlaceholder')} value={value.columnLabels} onValueChange={(v) => set({ columnLabels: v })} />
      <Input label={t('cellars.rack.rowLabels')} placeholder={t('cellars.rack.rowPlaceholder')} value={value.rowLabels} onValueChange={(v) => set({ rowLabels: v })} />
      <SingleSelect
        label={t('cellars.rack.depth')}
        selectedKeys={[String(value.depth)]}
        onSelectionChange={(keys) => {
          const [key] = Array.from(keys);
          if (key != null) set({ depth: Number(key) });
        }}
      >
        <SelectItem key="1">{t('cellars.rack.single')}</SelectItem>
        <SelectItem key="2">{t('cellars.rack.double')}</SelectItem>
      </SingleSelect>
      {drawable && (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-xs text-foreground-500">{t('cellars.rack.disabledHint')}</legend>
          <div className="overflow-auto max-h-56">
            <div className="inline-grid gap-1" style={{ gridTemplateColumns: `repeat(${columns}, auto)` }}>
              {Array.from({ length: rows }, (_, rowIndex) => Array.from({ length: columns }, (_, columnIndex) => {
                const name = cellName(columnIndex + 1, rowIndex + 1);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={off.has(name)}
                    aria-label={t('cellars.grid.slotTitle', { col: columnIndex + 1, row: rowIndex + 1 })}
                    onClick={() => toggle(name)}
                    className={`w-6 h-6 rounded border outline-none focus-visible:ring-2 focus-visible:ring-focus ${off.has(name) ? 'bg-default-300 border-default-400' : 'border-dashed border-default-300'}`}
                  />
                );
              }))}
            </div>
          </div>
        </fieldset>
      )}
    </div>
  );
}
