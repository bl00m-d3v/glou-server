'use client';
import React from 'react';
import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AI_PROVIDER_NAMES } from '@shared/ai';
import { useAiStatus } from '@/hooks/useAi';

/**
 * #1000: before anything is sent to an online AI, the member is told where it
 * goes and that it may be kept. Nothing is shown with a local model.
 */
export function AiDataNotice({ what }: { what: 'photo' | 'receipt' | 'cellar' }) {
  const { t } = useTranslation();
  const { data } = useAiStatus();
  if (data?.mode !== 'PUBLIC' || !data.provider) return null;
  return (
    <p className="flex items-start gap-2 text-left text-xs text-foreground-500 max-w-sm" data-testid="ai-data-notice">
      <Info size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
      <span>{t(`ai.notice.${what}`, { provider: AI_PROVIDER_NAMES[data.provider] })}</span>
    </p>
  );
}
