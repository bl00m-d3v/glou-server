'use client';
import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useReadOnly } from '@/hooks/useReadOnly';

/** #1012: tells a read-only member why the add and edit controls are not there. */
export function ReadOnlyNotice() {
  const { t } = useTranslation();
  const readOnly = useReadOnly();
  if (!readOnly) return null;
  return (
    <p role="status" data-testid="read-only-notice" className="flex items-center gap-2 px-4 py-2 text-sm bg-default-100 text-foreground-600 print:hidden">
      <Eye size={16} className="shrink-0" aria-hidden="true" />
      {t('readOnly.notice')}
    </p>
  );
}
