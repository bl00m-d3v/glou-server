'use client';
import React, { useState } from 'react';
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Textarea } from '@heroui/react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useBottleRecords } from '@/hooks/useBottleRecords';
import { useOfflineBlocked } from '@/components/offline/OfflineBlockedButton';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { formatCurrency, formatDate } from '@/lib/format';
import { BOTTLE_LEFT_REASONS, BOTTLE_RECORD_LIMITS, type BottleRecordView } from '@shared/bottle-record';
import { useReadOnly } from '@/hooks/useReadOnly';

interface Draft { id?: string; acquiredAt: string; source: string; price: string; note: string }

const EMPTY: Draft = { acquiredAt: '', source: '', price: '', note: '' };
const draftOf = (record: BottleRecordView): Draft => ({
  id: record.id,
  acquiredAt: record.acquiredAt ?? '',
  source: record.source ?? '',
  price: record.price === null ? '' : String(record.price),
  note: record.note ?? '',
});

/**
 * #1028: the optional records of single bottles. The count of bottles stays
 * the reference: when fewer are left than have a record, the member says which.
 */
export function BottleRecords({ productId }: { productId: string }) {
  const readOnly = useReadOnly();
  const { t, i18n } = useTranslation();
  const offline = useOfflineBlocked();
  const { list, save } = useBottleRecords(productId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showGone, setShowGone] = useState(false);
  if (!list || (readOnly && list.records.length === 0)) return null;

  const present = list.records.filter((record) => record.leftAt === null);
  const gone = list.records.filter((record) => record.leftAt !== null);
  const full = present.length >= list.inStock;
  const price = draft ? Number(draft.price.replace(',', '.')) : 0;
  const priceInvalid = !!draft && draft.price.trim() !== '' && !(price >= 0);

  const submit = async () => {
    if (!draft || priceInvalid) return;
    const data = {
      acquiredAt: draft.acquiredAt || null,
      source: draft.source.trim() || null,
      price: draft.price.trim() === '' ? null : price,
      note: draft.note.trim() || null,
    };
    try {
      await save.mutateAsync({ recordId: draft.id, data });
      setDraft(null);
    } catch {
      /* toast raised by the hook; the draft stays */
    }
  };

  const summary = (record: BottleRecordView) => [
    record.acquiredAt && formatDate(record.acquiredAt, i18n.language),
    record.source,
    record.price !== null && formatCurrency(record.price, i18n.language),
  ].filter(Boolean).join(' · ') || t('bottleRecords.unnamed');

  const line = (record: BottleRecordView) => (
    <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-divider p-2">
      <div className="min-w-0">
        <span className="text-sm">{summary(record)}</span>
        {record.leftReason && (
          <span className="block text-xs text-foreground-500">
            {t(`bottleRecords.reasons.${record.leftReason}`)} · {formatDate(record.leftAt as string, i18n.language)}
          </span>
        )}
        {record.note && <p className="text-xs text-foreground-500 break-words">{record.note}</p>}
      </div>
      {!readOnly && <div className="flex flex-wrap gap-1">
        {record.leftAt === null ? (
          <Dropdown>
            <DropdownTrigger>
              <Button size="sm" variant="flat" className={PHONE_TARGET} isDisabled={offline}>{t('bottleRecords.left')}</Button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={t('bottleRecords.left')}
              onAction={(key) => save.mutate({ recordId: record.id, data: { leftReason: key as (typeof BOTTLE_LEFT_REASONS)[number] } })}
            >
              {BOTTLE_LEFT_REASONS.map((reason) => <DropdownItem key={reason}>{t(`bottleRecords.reasons.${reason}`)}</DropdownItem>)}
            </DropdownMenu>
          </Dropdown>
        ) : (
          <Button size="sm" variant="light" className={PHONE_TARGET} isDisabled={offline || full} onPress={() => save.mutate({ recordId: record.id, data: { leftReason: null } })}>
            {t('bottleRecords.back')}
          </Button>
        )}
        <Button size="sm" variant="light" className={PHONE_TARGET} isDisabled={offline} onPress={() => setDraft(draftOf(record))}>{t('bottleRecords.edit')}</Button>
        <Button size="sm" variant="light" color="danger" className={PHONE_TARGET} isDisabled={offline} onPress={() => save.mutate({ recordId: record.id })}>{t('bottleRecords.delete')}</Button>
      </div>}
    </li>
  );

  const field = (key: 'acquiredAt' | 'source' | 'price', type: string, maxLength?: number) => (
    <Input
      type={type} size="sm" variant="bordered" maxLength={maxLength}
      label={t(`bottleRecords.${key}`)}
      placeholder={type === 'date' ? ' ' : undefined}
      inputMode={key === 'price' ? 'decimal' : undefined}
      value={draft?.[key] ?? ''}
      isInvalid={key === 'price' && priceInvalid}
      onValueChange={(value) => setDraft((current) => (current ? { ...current, [key]: value } : current))}
    />
  );

  return (
    <section aria-label={t('bottleRecords.title')} className="flex flex-col gap-2" data-testid="bottle-records">
      <h3 className="text-xs font-bold uppercase tracking-widest text-foreground-500">{t('bottleRecords.title')}</h3>
      {list.records.length === 0 && <p className="text-xs text-foreground-500">{t('bottleRecords.hint')}</p>}
      {list.unresolved > 0 && <p role="alert" className="text-sm text-warning-700">{t('bottleRecords.unresolved', { count: list.unresolved })}</p>}
      {present.length > 0 && <ul className="flex flex-col gap-2">{present.map(line)}</ul>}
      {draft ? (
        <div className="flex flex-col gap-2">
          {field('acquiredAt', 'date')}
          {field('source', 'text', BOTTLE_RECORD_LIMITS.source)}
          {field('price', 'text')}
          <Textarea
            size="sm" variant="bordered" maxLength={BOTTLE_RECORD_LIMITS.note}
            label={t('bottleRecords.note')}
            value={draft.note}
            onValueChange={(note) => setDraft((current) => (current ? { ...current, note } : current))}
          />
          <div className="flex gap-2">
            <Button size="sm" color="primary" className={PHONE_TARGET} isLoading={save.isPending} isDisabled={offline || priceInvalid} onPress={() => void submit()}>{t('actions.save')}</Button>
            <Button size="sm" variant="light" className={PHONE_TARGET} onPress={() => setDraft(null)}>{t('actions.cancel')}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly && <Button size="sm" variant="light" className={PHONE_TARGET} isDisabled={offline || full} onPress={() => setDraft(EMPTY)}>{t('bottleRecords.add')}</Button>}
          {full && list.inStock > 0 && <span className="text-xs text-foreground-500">{t('bottleRecords.full')}</span>}
          {present.length > 0 && (
            <Button as={Link} href={`/bottle-labels?product=${productId}`} size="sm" variant="light" className={PHONE_TARGET}>
              {t('bottleRecords.labels')}
            </Button>
          )}
          {gone.length > 0 && (
            <Button size="sm" variant="light" className={PHONE_TARGET} aria-expanded={showGone} onPress={() => setShowGone((open) => !open)}>
              {t('bottleRecords.gone', { count: gone.length })}
            </Button>
          )}
        </div>
      )}
      {showGone && !draft && <ul className="flex flex-col gap-2">{gone.map(line)}</ul>}
    </section>
  );
}
