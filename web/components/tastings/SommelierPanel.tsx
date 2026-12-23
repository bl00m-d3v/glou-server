'use client';
import React, { useState } from 'react';
import { Button, Card, CardBody } from '@heroui/react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AiDataNotice } from '@/components/ai/AiDataNotice';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { useAiStatus, useAskSommelier, useSommelierJob } from '@/hooks/useAi';
import { useReadOnly } from '@/hooks/useReadOnly';
import type { InventoryItem } from '@/lib/inventory/types';

const ERRORS = new Set(['AI_UNAVAILABLE', 'AI_TIMEOUT', 'AI_REFUSED', 'AI_LIMIT']);

/** #1000: « ask the sommelier » about the dish typed above the rule-based list. */
export function SommelierPanel({ dish, items, onPick }: {
  dish: string;
  items: readonly InventoryItem[];
  onPick: (itemId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { data: status } = useAiStatus();
  const ask = useAskSommelier();
  // #1012: the API refuses a read-only member's question.
  const readOnly = useReadOnly();
  const [asked, setAsked] = useState<{ dish: string; jobId: string } | null>(null);
  // An answer about another dish is not shown under this one.
  const job = useSommelierJob(asked?.dish === dish ? asked.jobId : null);
  if (!status?.sommelier || readOnly || !dish) return null;

  const current = asked?.dish === dish;
  const thinking = ask.isPending || (current && !job.isError && job.data?.status !== 'done' && job.data?.status !== 'failed');
  const code = ask.error?.message ?? (current ? job.data?.error ?? job.error?.message : undefined);
  const suggestions = current && job.data?.status === 'done' ? job.data.suggestions : null;
  const found = (suggestions ?? []).flatMap(({ itemId, reason }) => {
    const item = items.find((i) => i.id === itemId);
    return item ? [{ item, reason }] : [];
  });

  return (
    <div className="flex flex-col gap-2 mb-6">
      <Button
        color="primary"
        className={`self-start ${PHONE_TARGET}`}
        startContent={!thinking && <Sparkles size={16} />}
        isLoading={thinking}
        onPress={() => {
          ask.mutate(
            { dish, language: i18n.language.startsWith('fr') ? 'fr' : 'en' },
            { onSuccess: ({ jobId }) => setAsked({ dish, jobId }) },
          );
        }}
      >
        {t(thinking ? 'ai.sommelier.thinking' : 'ai.sommelier.ask')}
      </Button>
      <AiDataNotice what="cellar" />
      <div aria-live="polite" className="flex flex-col gap-2">
        {code && !thinking && (
          <p className="text-sm text-danger-600">{t(`ai.errors.${ERRORS.has(code) ? code : 'AI_FAILED'}`)}</p>
        )}
        {suggestions && found.length === 0 && <p className="text-sm text-foreground-500">{t('ai.sommelier.none')}</p>}
        {found.map(({ item, reason }) => (
          <Card key={item.id} radius="lg" shadow="sm">
            <CardBody className="flex-row flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-sm">{[item.name, item.producer, item.vintage].filter(Boolean).join(' · ')}</p>
                {reason && <p className="text-sm text-foreground-500">{reason}</p>}
              </div>
              <Button color="primary" variant="bordered" size="sm" className={PHONE_TARGET} onPress={() => onPick(item.id)}>
                {t('tastings.pairing.consumeNow')}
              </Button>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
