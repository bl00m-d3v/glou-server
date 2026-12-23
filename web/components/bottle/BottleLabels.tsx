'use client';
import React from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@heroui/react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { useReadOnly } from '@/hooks/useReadOnly';
import { MainLayout } from '@/components/ui/MainLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { usePublicUrl } from '@/hooks/useAppVersion';
import { productsClient } from '@/lib/products/client';
import type { Product } from '@/lib/products/types';
import { readLabelSelection } from '@/lib/inventory/labelSelection';
import { summarizeStock } from '@shared/units';
import { qk } from '@/lib/queryKeys';
import { notifyError } from '@/lib/toast';

/**
 * #1029: a sheet of labels, printed by the browser (which also saves it as a
 * PDF): for one wine (`?product=`), for the bottles of one cellar (`?cellar=`)
 * or for the wines ticked in the list (`?selection`). A label names a bottle
 * record.
 */
export function BottleLabels() {
  const params = useSearchParams();
  const productId = params.get('product');
  const cellarId = params.get('cellar');
  const selection = params.has('selection');
  if (!productId && !cellarId && !selection) return <MainLayout>{null}</MainLayout>;
  return <MainLayout><Sheet productId={productId} cellarId={cellarId} /></MainLayout>;
}

interface LabelWine {
  product: Pick<Product, 'id' | 'name' | 'producer' | 'vintage'>;
  /** A cellar's sheet: the bottles of this wine that are in it. */
  limit?: number;
}

/** The wines of the sheet; cigars have no bottle record. */
async function labelWines(productId: string | null, cellarId: string | null): Promise<LabelWine[]> {
  if (productId) return [{ product: await productsClient.get(productId) }];
  const { data } = await productsClient.list(cellarId ? { cellarId } : {});
  const bottled = data.filter((product) => product.category !== 'cigar');
  if (cellarId) {
    return bottled.flatMap((product) => {
      const limit = summarizeStock(product.items, { kind: 'bottle', cellarId }).unitsHere ?? 0;
      return limit > 0 ? [{ product, limit }] : [];
    });
  }
  const ticked = new Set(readLabelSelection());
  return bottled.filter((product) => ticked.has(product.id)).map((product) => ({ product }));
}

function Sheet({ productId, cellarId }: { productId: string | null; cellarId: string | null }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const readOnly = useReadOnly();
  const wines = useQuery({
    queryKey: qk.products.labels(productId ?? cellarId ?? 'selection'),
    queryFn: () => labelWines(productId, cellarId),
  });
  const lists = useQueries({
    queries: (wines.data ?? []).map(({ product }) => ({
      queryKey: qk.products.records(product.id),
      queryFn: () => productsClient.records(product.id),
    })),
  });
  // #625: the configured public address, so a label printed from localhost still opens on a phone.
  const { data: publicUrl, isPending: urlPending } = usePublicUrl(true);
  const appUrl = publicUrl ? publicUrl.replace(/\/+$/, '') : typeof window !== 'undefined' ? window.location.origin : '';
  const isLocalhost = !publicUrl && typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  const loading = wines.isPending || lists.some((list) => list.isPending);
  const sheets = (wines.data ?? []).map(({ product, limit }, index) => {
    const list = lists[index]?.data;
    const present = list?.records.filter((record) => record.leftAt === null) ?? [];
    const wanted = list ? Math.min(limit ?? list.inStock, list.inStock) : 0;
    return { product, records: present.slice(0, limit), missing: Math.max(0, wanted - present.length) };
  });
  const labels = sheets.flatMap(({ product, records }) => records.map((record) => ({ product, record })));
  const missing = sheets.reduce((sum, sheet) => sum + sheet.missing, 0);
  const failed = wines.isError || lists.some((list) => list.isError);

  const createMissing = useMutation({
    meta: { handlesError: true },
    mutationFn: async () => {
      for (const sheet of sheets) {
        for (let i = 0; i < sheet.missing; i++) await productsClient.addRecord(sheet.product.id, {});
      }
    },
    onError: (error) => notifyError('bottleRecords.error', undefined, error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.products.allRecords }),
  });

  return (
    <div className="max-w-3xl mx-auto px-4 pt-6 pb-24 md:pb-6">
      <PageHeader
        icon={QrCode}
        title={t('bottleLabels.title')}
        actions={(
          <Button color="primary" size="sm" className={`print:hidden ${PHONE_TARGET}`} startContent={<Printer size={16} />} isDisabled={labels.length === 0 || loading || urlPending} onPress={() => window.print()}>
            {t('bottleLabels.print')}
          </Button>
        )}
      />
      {failed && <p role="alert" className="text-danger">{t('bottleLabels.loadError')}</p>}
      {!urlPending && isLocalhost && <p className="print:hidden mb-3 text-sm text-warning-700">{t('bottleLabels.localhost')}</p>}
      {missing > 0 && !readOnly && (
        <div className="print:hidden mb-4 flex flex-wrap items-center gap-3">
          <p className="text-sm">{t('bottleLabels.missing', { count: missing })}</p>
          <Button size="sm" variant="flat" className={PHONE_TARGET} isLoading={createMissing.isPending} onPress={() => createMissing.mutate()}>
            {t('bottleLabels.create')}
          </Button>
        </div>
      )}
      {!loading && !failed && labels.length === 0 && <p className="text-default-500">{t(productId ? 'bottleLabels.empty' : 'bottleLabels.emptyMany')}</p>}
      {!urlPending && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2">
          {labels.map(({ product, record }) => (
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
