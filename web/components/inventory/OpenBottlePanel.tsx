'use client';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, SelectItem } from '@heroui/react';
import { GlassWater } from 'lucide-react';
import { finishBy, POUR_PRESETS_ML, PRESERVATION_METHODS, spoilsOnceOpen, type OpenBottleView, type PreservationMethod } from '@shared/preservation';
import { SingleSelect } from '@/components/ui/SingleSelect';
import { ErrorState } from '@/components/ui/ErrorState';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { client } from '@/lib/api';
import { qk, invalidateAfterInventoryChange } from '@/lib/queryKeys';
import { notifyError, notifySuccess } from '@/lib/toast';
import { formatDate } from '@/lib/format';
import { useReadOnly } from '@/hooks/useReadOnly';
import type { ProductItem } from '@/lib/products/types';

/** #1005: serve a glass from an open bottle, and record how it is kept. */
export function OpenBottlePanel({ item, category }: { item: ProductItem; category: string }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const readOnly = useReadOnly();
  const url = `/inventory/${encodeURIComponent(item.id)}`;
  const key = qk.pours(item.id);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await client.get<OpenBottleView>(`${url}/pours`)).data,
    enabled: expanded,
  });
  const done = (data: OpenBottleView) => queryClient.setQueryData(key, data);
  const pour = useMutation({
    meta: { handlesError: true },
    mutationFn: async (volumeMl: number) => (await client.post<OpenBottleView>(`${url}/pours`, { volumeMl })).data,
    onSuccess: (data, volumeMl) => {
      done(data);
      notifySuccess('pours.served', { volume: volumeMl });
    },
    onError: (error) => notifyError('pours.failed', undefined, error),
    onSettled: () => invalidateAfterInventoryChange(queryClient),
  });
  const preserve = useMutation({
    meta: { handlesError: true },
    mutationFn: async (preservation: PreservationMethod | null) => (await client.put<OpenBottleView>(`${url}/preservation`, { preservation })).data,
    onSuccess: done,
    onError: (error) => notifyError('pours.failed', undefined, error),
    onSettled: () => invalidateAfterInventoryChange(queryClient),
  });

  const method = query.data?.preservation ?? (item.preservation as PreservationMethod | null);
  const limit = spoilsOnceOpen(category)
    ? finishBy(item.openedAt, query.data?.pours[0]?.pouredAt ?? null, method)
    : null;

  return (
    <div className="mt-1">
      <Button size="sm" variant="light" className={PHONE_TARGET} startContent={<GlassWater size={14} />} aria-expanded={expanded} onPress={() => setExpanded((open) => !open)}>
        {t('pours.title')}
      </Button>
      {expanded && query.isError && <ErrorState error={query.error} message={t('pours.failed')} onRetry={() => void query.refetch()} isRetrying={query.isFetching} />}
      {expanded && query.data && (
        <div className="flex flex-col gap-2 pt-1" data-testid="open-bottle-panel">
          {!readOnly && <div className="flex flex-wrap gap-2">
            {POUR_PRESETS_ML.map((volume) => (
              <Button key={volume} size="sm" variant="flat" className={PHONE_TARGET} isDisabled={pour.isPending} onPress={() => pour.mutate(volume)}>
                {t('pours.serve', { volume })}
              </Button>
            ))}
          </div>}
          <SingleSelect
            isDisabled={readOnly}
            size="sm"
            variant="bordered"
            label={t('pours.preservation')}
            selectedKeys={[method ?? 'none']}
            onSelectionChange={(keys) => {
              const [value] = Array.from(keys);
              if (value != null) preserve.mutate(value === 'none' ? null : (value as PreservationMethod));
            }}
          >
            {['none', ...PRESERVATION_METHODS].map((value) => <SelectItem key={value}>{t(`pours.methods.${value}`)}</SelectItem>)}
          </SingleSelect>
          {limit && <p className="text-xs text-foreground-500">{t('pours.finishBy', { date: formatDate(limit, i18n.language) })}</p>}
          {query.data.pours.length > 0 && (
            <ul className="text-xs text-foreground-500">
              {query.data.pours.slice(0, 5).map((entry) => (
                <li key={entry.id}>{formatDate(entry.pouredAt, i18n.language)} · {entry.volumeMl} ml</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
