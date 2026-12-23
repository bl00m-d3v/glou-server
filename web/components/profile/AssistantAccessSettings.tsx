'use client';
import React, { useState } from 'react';
import { Button, Input } from '@heroui/react';
import { Bot, Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAssistantAccess, useCreateAssistantToken, useRevokeAssistantToken } from '@/hooks/useAssistantAccess';
import { TwoFactorCodeInput } from '@/components/auth/TwoFactorCodeInput';
import { authErrorMessage } from '@/lib/auth/error-message';
import { copyText } from '@/lib/clipboard';
import { formatDate } from '@/lib/format';
import { notifyError, notifySuccess } from '@/lib/toast';
import { PHONE_TARGET } from '@/components/ui/touchTarget';

/**
 * #997: the member's token for their own AI assistant. Shown only while the
 * administrator has switched the access on.
 */
export function AssistantAccessSettings({ isTwoFactorEnabled, readOnly }: { isTwoFactorEnabled: boolean; readOnly: boolean }) {
  const { t, i18n } = useTranslation();
  const { data: access } = useAssistantAccess();
  const create = useCreateAssistantToken();
  const revoke = useRevokeAssistantToken();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Switched off: a member who still has a token keeps the way to revoke it.
  if (!access || (!access.enabled && !access.createdAt)) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    create.mutate({ password, ...(isTwoFactorEnabled ? { code } : {}) }, {
      onSuccess: (data) => { setToken(data.token); setPassword(''); setCode(''); },
      onError: (err) => setError(authErrorMessage(t, err, 'profile.assistant.errors')),
    });
  };

  const copy = async (value: string) => {
    if (await copyText(value)) notifySuccess('profile.assistant.copied');
    else notifyError('profile.assistant.copyFailed');
  };

  const line = (label: string, value: string) => (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-foreground-500">{label}</span>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 break-all rounded-lg bg-default-100 px-2 py-1 text-xs">{value}</code>
        <Button isIconOnly size="sm" variant="light" aria-label={`${t('profile.assistant.copy')} : ${label}`} className={PHONE_TARGET} onPress={() => void copy(value)}>
          <Copy size={15} />
        </Button>
      </div>
    </div>
  );

  return (
    <div className="bg-content1 border border-divider rounded-2xl p-6 flex flex-col gap-4" data-testid="assistant-access">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold"><Bot size={18} aria-hidden="true" />{t('profile.assistant.title')}</h2>
        <p className="text-sm text-foreground-500 mt-1">{t(readOnly ? 'profile.assistant.descriptionReadOnly' : 'profile.assistant.description')}</p>
      </div>

      {access.enabled ? (
        <>
          {line(t('profile.assistant.mcpUrl'), access.mcpUrl)}
          {line(t('profile.assistant.openApiUrl'), access.openApiUrl)}
        </>
      ) : (
        <p className="text-sm text-warning-700 dark:text-warning">{t('profile.assistant.disabled')}</p>
      )}

      {token && (
        <div role="status" className="flex flex-col gap-2 rounded-xl border border-success-200 bg-success-50 p-3">
          <p className="text-sm font-medium">{t('profile.assistant.tokenOnce')}</p>
          {line(t('profile.assistant.token'), token)}
        </div>
      )}

      {access.createdAt && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            {t('profile.assistant.createdOn', { date: formatDate(access.createdAt, i18n.language) })}
            {' · '}
            {access.lastUsedAt
              ? t('profile.assistant.lastUsed', { date: formatDate(access.lastUsedAt, i18n.language) })
              : t('profile.assistant.neverUsed')}
          </span>
          <Button size="sm" variant="light" color="danger" className={PHONE_TARGET} isLoading={revoke.isPending} onPress={() => { setToken(null); revoke.mutate(); }}>
            {t('profile.assistant.revoke')}
          </Button>
        </div>
      )}

      {access.enabled && (
        <form onSubmit={submit} className="flex flex-col gap-3 max-w-sm">
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Input
            type="password" label={t('profile.passwordLabel')} labelPlacement="outside" variant="bordered"
            autoComplete="current-password" value={password} onValueChange={setPassword}
          />
          {isTwoFactorEnabled && <TwoFactorCodeInput value={code} onValueChange={setCode} allowBackupCode isDisabled={create.isPending} />}
          <Button type="submit" color="primary" variant="bordered" isLoading={create.isPending} isDisabled={!password || (isTwoFactorEnabled && code.length < 6)}>
            {t(access.createdAt ? 'profile.assistant.replace' : 'profile.assistant.create')}
          </Button>
        </form>
      )}
    </div>
  );
}
