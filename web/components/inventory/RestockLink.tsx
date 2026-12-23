'use client';
import React, { useState } from 'react';
import { Button, Input, button as buttonStyles } from '@heroui/react';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSetRestockLink } from '@/hooks/useProducts';
import { useOfflineBlocked } from '@/components/offline/OfflineBlockedButton';
import { PHONE_TARGET } from '@/components/ui/touchTarget';
import { useReadOnly } from '@/hooks/useReadOnly';

/** Only an http(s) address is stored, and only such a one is offered as a link. */
const isWebAddress = (url: string) => /^https?:\/\/[^\s/]+/i.test(url) && URL.canParse(url);

/**
 * FEAT-124 (#1032): where this wine is bought again. The link opens in another
 * tab; Glou itself never loads it.
 */
export function RestockLink({ productId, url }: { productId: string; url: string | null }) {
  const readOnly = useReadOnly();
  const { t } = useTranslation();
  const offline = useOfflineBlocked();
  const save = useSetRestockLink();
  const [draft, setDraft] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const close = () => { setDraft(null); setTried(false); };

  const submit = async () => {
    const next = (draft ?? '').trim();
    if (next && !isWebAddress(next)) { setTried(true); return; }
    try {
      await save.mutateAsync({ id: productId, url: next || null });
      close();
    } catch {
      /* toast raised by useSetRestockLink */
    }
  };

  // A read-only member has nothing to add: no empty section for them.
  if (readOnly && !url) return null;

  return (
    <section aria-label={t('familyDrawer.restock.title')} className="flex flex-col gap-2" data-testid="restock-link">
      <h3 className="text-xs font-bold uppercase tracking-widest text-foreground-500">{t('familyDrawer.restock.title')}</h3>
      {draft === null ? (
        <div className="flex flex-wrap items-center gap-2">
          {/* A real link, drawn as a button. */}
          {url && isWebAddress(url) && (
            <a
              href={url} target="_blank" rel="noopener noreferrer"
              className={buttonStyles({ size: 'sm', variant: 'flat', color: 'primary', className: PHONE_TARGET })}
            >
              <ExternalLink size={14} aria-hidden="true" />
              {t('familyDrawer.restock.open')}
            </a>
          )}
          {!readOnly && (
            <Button size="sm" variant="light" className={PHONE_TARGET} isDisabled={offline} onPress={() => setDraft(url ?? '')}>
              {t(url ? 'familyDrawer.restock.edit' : 'familyDrawer.restock.add')}
            </Button>
          )}
        </div>
      ) : (
        <>
          <Input
            autoFocus type="url" size="sm" variant="bordered"
            aria-label={t('familyDrawer.restock.field')}
            placeholder="https://"
            value={draft}
            onValueChange={setDraft}
            onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
            isInvalid={tried && !isWebAddress(draft.trim())}
            errorMessage={t('familyDrawer.restock.invalid')}
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" color="primary" className={PHONE_TARGET} isLoading={save.isPending} isDisabled={offline} onPress={() => void submit()}>
              {t('actions.save')}
            </Button>
            <Button size="sm" variant="light" className={PHONE_TARGET} onPress={close}>{t('actions.cancel')}</Button>
            {url && (
              <Button size="sm" variant="light" color="danger" className={PHONE_TARGET} isDisabled={offline || save.isPending} onPress={() => { setDraft(''); setTried(false); save.mutate({ id: productId, url: null }, { onSuccess: close }); }}>
                {t('familyDrawer.restock.remove')}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
