'use client';
import React from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@heroui/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { MainLayout } from '@/components/ui/MainLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { useBottleRecords } from '@/hooks/useBottleRecords';
import { usePublicUrl } from '@/hooks/useAppVersion';
import { productsClient } from '@/lib/products/client';
import { qk } from '@/lib/queryKeys';
import { notifyError } from '@/lib/toast';

/**
 * #1029: a sheet of labels for the bottles of one wine, printed by the browser
 * (which also saves it as a PDF). A label names a bottle record.
 */
export function BottleLabels() {
  const productId = useSearchParams().get('product') ?? '';
  return <MainLayout>{productId ? <Sheet productId={productId} /> : null}</MainLayout>;
}

function Sheet({ productId }: { productId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { list } = useBottleRecords(productId);
  const { data: product, isError } = useQuery({ queryKey: qk.products.detail(productId), queryFn: () => productsClient.get(productId) });
  // #625: the configured public address, so a label printed from localhost still opens on a phone.
  const { data: publicUrl, isPending } = usePublicUrl(true);
  const appUrl = publicUrl ? publicUrl.replace(/\/+$/, '') : typeof window !== 'undefined' ? window.location.origin : '';
  const isLocalhost = !publicUrl && typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  const present = list?.records.filter((record) => record.leftAt === null) ?? [];
  const missing = list ? Math.max(0, list.inStock - present.length) : 0;
  const createMissing = useMutation({
    meta: { handlesError: true },
    mutationFn: async () => {
      for (let i = 0; i < missing; i++) await productsClient.addRecord(productId, {});
    },
    onError: (error) => notifyError('bottleRecords.error', undefined, error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.products.records(productId) }),
  });

  return (
    <div className="max-w-3xl mx-auto px-4 pt-6 pb-24 md:pb-6">
      <PageHeader
        icon={QrCode}
        title={t('bottleLabels.title')}
        actions={(
          <Button color="primary" size="sm" className={`print:hidden ${PHONE_TARGET}`} startContent={<Printer size={16} />} isDisabled={present.length === 0 || isPending} onPress={() => window.print()}>
            {t('bottleLabels.print')}
          </Button>
        )}
      />
      {isError && <p role="alert" className="text-danger">{t('bottleLabels.loadError')}</p>}
      {!isPending && isLocalhost && <p className="print:hidden mb-3 text-sm text-warning-700">{t('bottleLabels.localhost')}</p>}
      {missing > 0 && (
        <div className="print:hidden mb-4 flex flex-wrap items-center gap-3">
          <p className="text-sm">{t('bottleLabels.missing', { count: missing })}</p>
          <Button size="sm" variant="flat" className={PHONE_TARGET} isLoading={createMissing.isPending} onPress={() => createMissing.mutate()}>
            {t('bottleLabels.create')}
          </Button>
        </div>
      )}
      {list && present.length === 0 && <p className="text-default-500">{t('bottleLabels.empty')}</p>}
      {product && !isPending && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2">
          {present.map((record) => (
            <li key={record.id} data-testid="bottle-label" className="flex items-center gap-2 rounded-md border border-divider bg-white p-2 text-black break-inside-avoid">
              <QRCodeSVG value={`${appUrl}/bottle/${record.id}`} size={72} className="shrink-0" />
              <div className="min-w-0 text-xs leading-tight">
                <span className="block font-semibold break-words">{product.name}</span>
                <span className="block break-words">{product.producer}</span>
                {product.vintage && <span className="block">{product.vintage}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
