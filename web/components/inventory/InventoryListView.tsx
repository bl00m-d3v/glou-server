'use client';
import React, { useMemo } from 'react';
import { Table, TableHeader, TableColumn, TableBody, Button, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem } from '@heroui/react';
import { Columns3 } from 'lucide-react';
import { ACCESSIBLE_POPOVER } from '@/components/ui/accessiblePopover';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { Product } from '@/lib/products/types';
import { InventoryListRow, REGION_CELL, CELLAR_CELL } from './InventoryListRow';
import type { InventoryGridViewProps } from './InventoryGridView';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { mergePageSelection } from '@/lib/inventory/pageSelection';

/** #1010: the columns that can be switched off; the wine, its stock and the actions stay. */
const OPTIONAL_COLUMNS = ['producer', 'vintage', 'region', 'cellar', 'peak', 'status'] as const;
const parseHidden = (raw: string): string => raw;

interface ColDef {
  key: string;
  label: string;
  width?: number;
  className?: string;
  /** A header read by screen readers only: the column shows an icon (#708). */
  srOnly?: boolean;
}

export interface InventoryListViewProps extends Omit<InventoryGridViewProps, 'anchorId' | 'onSelectToggle'> {
  /** Replaces the bulk selection (the same one the card view edits). */
  onSelectedIdsChange: (ids: Set<string>) => void;
}

/** Table (list) rendering of the current inventory page, plus its pagination bar. */
export function InventoryListView({
  items,
  stockOf,
  cellarNameOf,
  categoryLabel,
  onEdit,
  onDelete,
  onView,
  t,
  bulkMode,
  selectedIds,
  onSelectedIdsChange,
  pendingSyncIds,
  page,
  totalPages,
  totalItems,
  setCurrentPage,
}: InventoryListViewProps) {
  // Recette n°5 ter of #847: a cigar has neither vintage nor drinking window,
  // so a page of cigars only leaves those two always-empty columns out.
  const cigarsOnly = items.length > 0 && items.every((item) => item.category === 'cigar');
  const [storedHidden, setStoredHidden] = usePersistedState<string>('list-hidden-columns', '', { parse: parseHidden });
  const hidden = useMemo(() => new Set(storedHidden.split(',').filter(Boolean)), [storedHidden]);
  const allColumns = useMemo<ColDef[]>(() => [
    { key: 'icon', label: t('inventory.fields.category'), width: 40, srOnly: true },
    { key: 'name', label: t('inventory.fields.name') },
    { key: 'producer', label: t('inventory.fields.producer'), className: 'hidden sm:table-cell' },
    ...(cigarsOnly ? [] : [{ key: 'vintage', label: t('inventory.fields.vintage'), className: 'text-center' }]),
    { key: 'region', label: t('inventory.fields.region'), className: REGION_CELL },
    { key: 'cellar', label: t('view.columns.cellar'), className: CELLAR_CELL },
    { key: 'stock', label: t('familyList.stockColumn') },
    ...(cigarsOnly ? [] : [{ key: 'peak', label: t('view.columns.peak'), className: 'text-center hidden sm:table-cell' }]),
    { key: 'status', label: t('view.columns.status'), className: 'hidden sm:table-cell' },
    { key: 'actions', label: t('admin.maturityRefs.columns.actions'), className: 'text-right' },
  ], [t, cigarsOnly]);
  const tableColumns = useMemo(() => allColumns.filter((column) => !hidden.has(column.key)), [allColumns, hidden]);
  const choices = allColumns.filter((column) => (OPTIONAL_COLUMNS as readonly string[]).includes(column.key));

  return (
    <>
      {/* Selection mode uses the table's own selection, which draws the
          checkboxes and ticks a row on click. Rows hand-built with their own
          checkbox stayed as first drawn: the table reuses a row until its
          bottle, its columns or the selection mode change. No row action while
          selecting: with one, a click opens the row instead of ticking it as
          long as nothing is selected. */}
      <div className="flex justify-end mb-2">
        <Dropdown {...ACCESSIBLE_POPOVER} placement="bottom-end">
          <DropdownTrigger>
            <Button size="sm" variant="light" className={PHONE_TARGET} startContent={<Columns3 size={14} />}>
              {t('view.columns.choose')}
            </Button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={t('view.columns.choose')}
            selectionMode="multiple"
            closeOnSelect={false}
            selectedKeys={new Set(choices.filter((column) => !hidden.has(column.key)).map((column) => column.key))}
            onSelectionChange={(keys) => {
              // A column not offered here (a page of cigars) keeps its setting.
              const offered = new Set(choices.map((column) => column.key));
              const next = OPTIONAL_COLUMNS.filter((key) => (offered.has(key) ? keys !== 'all' && !keys.has(key) : hidden.has(key)));
              setStoredHidden(next.join(','));
            }}
          >
            {choices.map((column) => (
              <DropdownItem key={column.key}>{column.label}</DropdownItem>
            ))}
          </DropdownMenu>
        </Dropdown>
      </div>
      {/* Remounted when the columns change: the table keeps its rows' cells otherwise. */}
      <Table
        key={tableColumns.map((column) => column.key).join()}
        isCompact
        isStriped={false}
        shadow="none"
        radius="none"
        classNames={{ wrapper: 'border border-divider rounded-xl @container' }}
        aria-label={t('nav.bottles')}
        selectionMode={bulkMode ? 'multiple' : 'none'}
        color="primary"
        selectedKeys={selectedIds}
        onSelectionChange={(keys) =>
          onSelectedIdsChange(mergePageSelection(selectedIds, items.map((i) => i.id), keys))
        }
        onRowAction={bulkMode ? undefined : (key) => {
          const found = items.find((i) => i.id === String(key));
          if (!found) return;
          onView(found);
        }}
      >
        <TableHeader columns={tableColumns}>
          {(col) => (
            <TableColumn key={col.key} width={col.width} className={col.className}>
              {col.srOnly ? <span className="sr-only">{col.label}</span> : col.label}
            </TableColumn>
          )}
        </TableHeader>
        {/* #738: static rows, not the `items` render function. The table
            caches a row built from `items` by its bottle object and reuses it
            until that object changes, so what is computed beside the bottle
            (pending-sync icon, cellar name, category label after a language
            switch) stayed as first drawn. Static rows are rebuilt on every
            render. */}
        <TableBody>
          {items.map((item: Product) => React.cloneElement(
            InventoryListRow({
              item,
              stock: stockOf(item),
              categoryLabel: categoryLabel(item.category),
              cellarName: cellarNameOf(item),
              onEdit,
              onDelete,
              t,
              hasPendingSync: pendingSyncIds.has(item.id),
              cigarsOnly,
              hiddenColumns: hidden,
            }),
            { key: item.id }
          ))}
        </TableBody>
      </Table>
      <PaginationBar
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPrev={() => setCurrentPage((p) => Math.max(1, p - 1))}
        onNext={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
        labelPage={t('pagination.page')}
        labelOf={t('pagination.of')}
        labelItems={t('pagination.items')}
      />
    </>
  );
}
