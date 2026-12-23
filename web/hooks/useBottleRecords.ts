'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productsClient, type BottleRecordWrite } from '@/lib/products/client';
import { qk } from '@/lib/queryKeys';
import { notifyError } from '@/lib/toast';

/** #1028: a wine's bottle records and the writes on them. */
export function useBottleRecords(productId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: qk.products.records(productId), queryFn: () => productsClient.records(productId) });
  const save = useMutation<void, Error, { recordId?: string; data?: BottleRecordWrite }>({
    meta: { handlesError: true },
    // No id: a new record. No data: the record is deleted.
    mutationFn: ({ recordId, data }) => {
      if (!recordId) return productsClient.addRecord(productId, data ?? {});
      return data ? productsClient.updateRecord(recordId, data) : productsClient.removeRecord(recordId);
    },
    onError: (error) => notifyError('bottleRecords.error', undefined, error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.products.records(productId) }),
  });
  return { list: query.data, save };
}
