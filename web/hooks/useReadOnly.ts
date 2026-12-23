import { useMe } from '@/hooks/useAuth';

/**
 * #1012: true for a read-only member. Hides what they cannot do; the API
 * refuses it anyway.
 */
export function useReadOnly(): boolean {
  return useMe().data?.isViewer === true;
}
