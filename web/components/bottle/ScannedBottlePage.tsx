'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Button, Spinner } from '@heroui/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GlassWater } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MainLayout } from '@/components/ui/MainLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { productsClient } from '@/lib/products/client';
import { invalidateAfterInventoryChange, qk } from '@/lib/queryKeys';
import { formatCurrency, formatDate } from '@/lib/format';
import { randomId } from '@/lib/uuid';
import { notifyError } from '@/lib/toast';

/**
 * #1030: what a label opens. The page needs a session (the label carries only
 * the record's id, which grants nothing), and the take-out is one button.
 */
export function ScannedBottlePage({ recordId }: { recordId: string }) {
  return (
    <MainLayout>
      <ScannedBottleView recordId={recordId} />
    </MainLayout>
  );
}

export function ScannedBottleView({ recordId }: { recordId: string }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = qk.products.scanned(recordId);
  const { data, isError, isLoading } = useQuery({ queryKey, queryFn: () => productsClient.record(recordId) });
  // One key for this bottle's take-out: a second tap after a lost answer does not drink two.
  const [key] = useState(randomId);
  const drink = useMutation({
    meta: { handlesError: true },
    mutationFn: async () => {
      await productsClient.bulk({ action: 'drink', items: [{ productId: data!.product.id, count: 1 }] }, key);
      await productsClient.updateRecord(recordId, { leftReason: 'consumed' });
    },
    onError: (error) => notifyError('bottleScan.error', undefined, error),
    onSettled: () => invalidateAfterInventoryChange(queryClient),
  });

  if (isLoading) return <div className="flex justify-center"><Spinner aria-label={t('status.loading')} /></div>;
  if (isError || !data) return <p role="alert" className="text-center">{t('bottleScan.unknown')}</p>;

  const { record, product, inStock } = data;
  const facts = [
    record.acquiredAt && formatDate(record.acquiredAt, i18n.language),
    record.source,
    record.price !== null && formatCurrency(record.price, i18n.language),
  ].filter(Boolean).join(' · ');

  return (
    <div className="max-w-md mx-auto flex flex-col gap-4 text-center px-4 pt-6 pb-24 md:pb-6">
      <PageHeader
        icon={GlassWater}
        title={`${product.name}${product.vintage ? ` ${product.vintage}` : ''}`}
        subtitle={product.producer}
        className="mb-0 text-left"
      />
      {facts && <p className="text-sm">{facts}</p>}
      {record.note && <p className="text-sm break-words">{record.note}</p>}
      <p className="text-sm text-foreground-500">{t('bottleScan.inStock', { count: inStock })}</p>
      {record.leftAt === null && inStock > 0 ? (
        <Button color="primary" size="lg" startContent={<GlassWater size={18} />} isLoading={drink.isPending} onPress={() => drink.mutate()}>
          {t('bottleScan.drink')}
        </Button>
      ) : (
        <p role="status" className="font-medium">{t(drink.isSuccess ? 'bottleScan.done' : 'bottleScan.gone')}</p>
      )}
      <Button as={Link} href={`/bottles?scan=${product.id}`} variant="light" className={PHONE_TARGET}>{t('bottleScan.open')}</Button>
    </div>
  );
}
