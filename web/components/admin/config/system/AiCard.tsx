'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, CheckboxGroup, Input, Radio, RadioGroup } from '@heroui/react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  AI_DEFAULT_MODELS, AI_MODES, AI_PROVIDERS, AI_PROVIDER_NAMES, SOMMELIER_FIELDS,
  type AiMode, type AiProvider, type SommelierField,
} from '@shared/ai';
import { configClient, type AdminReauth, type AiConfigPayload, type SystemConfigPublic } from '@/lib/config/client';
import { useAdminStepUp } from '@/components/admin/AdminStepUpDialog';
import { useAiStatus } from '@/hooks/useAi';
import { qk } from '@/lib/queryKeys';
import { notifyError, notifySuccess } from '@/lib/toast';
import { ConfigCard, SaveBar, useConfigForm, useConfigSaved, configErrorKey } from '../shared';
import { useGuardedSave } from '../useGuardedSave';

const SCAN_PROFILE_COMMAND = 'docker compose --profile scan up -d';

const toForm = (cfg: SystemConfigPublic) => ({
  aiMode: cfg.aiMode as AiMode,
  aiProvider: cfg.aiProvider as AiProvider,
  aiModel: cfg.aiModel ?? '',
  aiSommelierFields: [...cfg.aiSommelierFields] as SommelierField[],
  /** Typed here only; an empty field keeps the saved key. */
  apiKey: '',
});

/** The `?code=` OpenRouter adds when it sends the admin back, removed from the address bar. */
function takeOpenRouterCode(): string | null {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('openrouter')) return null;
  const code = url.searchParams.get('code');
  url.searchParams.delete('openrouter');
  url.searchParams.delete('code');
  window.history.replaceState(window.history.state, '', url);
  return code;
}

/** #1000: None, Private (Ollama) or Public (OpenRouter, Mistral), for the whole instance. */
export function AiCard({ config }: { config: SystemConfigPublic }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: status } = useAiStatus();
  const { form, update, reset, isDirty } = useConfigForm(toForm(config));
  const onSaved = useConfigSaved();
  const stepUp = useAdminStepUp();
  const { submit, saving } = useGuardedSave(stepUp);
  const [pastedCode, setPastedCode] = useState('');
  const [signInUrl, setSignInUrl] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const saved = (updated: SystemConfigPublic) => {
    onSaved(updated);
    void queryClient.invalidateQueries({ queryKey: qk.ai.status });
    void queryClient.invalidateQueries({ queryKey: qk.scan.status });
  };

  const finish = async (code: string) => {
    setFinishing(true);
    try {
      const updated = await configClient.finishOpenRouter(code);
      saved(updated);
      reset(toForm(updated));
      setPastedCode('');
      setSignInUrl(null);
      notifySuccess('adminConfig.ai.signedIn');
    } catch (err) {
      notifyError(configErrorKey(err));
    } finally {
      setFinishing(false);
    }
  };

  // Back from OpenRouter: the code is in the address, exchanged once.
  const returned = useRef(false);
  useEffect(() => {
    if (returned.current) return;
    returned.current = true;
    const code = takeOpenRouterCode();
    if (code) void Promise.resolve().then(() => finish(code));
  });

  const keyProvider = form.aiProvider;
  const keySet = keyProvider === 'MISTRAL' ? config.mistralKeySet : config.openrouterKeySet;

  const send = (payload: AiConfigPayload) => submit(true, t('adminConfig.stepUp.ai'), async (reauth?: AdminReauth) => {
    const updated = await configClient.updateAi(payload, reauth!);
    saved(updated);
    reset(toForm(updated));
    notifySuccess('adminConfig.ai.saved');
  });

  const payload = (): AiConfigPayload => {
    const { apiKey, aiModel, ...rest } = form;
    return {
      ...rest,
      aiModel: aiModel.trim() || null,
      ...(apiKey.trim() ? { [keyProvider === 'MISTRAL' ? 'mistralKey' : 'openrouterKey']: apiKey.trim() } : {}),
    };
  };

  const removeKey = () => send({ ...payload(), [keyProvider === 'MISTRAL' ? 'mistralKey' : 'openrouterKey']: null });

  const signIn = (redirect: boolean) => submit(true, t('adminConfig.stepUp.ai'), async (reauth?: AdminReauth) => {
    const { url } = await configClient.startOpenRouter(reauth!);
    const target = new URL(url);
    if (!redirect) {
      setSignInUrl(target.toString());
      return;
    }
    target.searchParams.set('callback_url', `${window.location.origin}/admin?tab=system&openrouter=1`);
    window.location.assign(target.toString());
  });

  return (
    <ConfigCard id="config-ai" icon={Sparkles} title={t('adminConfig.ai.title')} description={t('adminConfig.ai.description')} isDirty={isDirty}>
      <RadioGroup aria-label={t('adminConfig.ai.title')} value={form.aiMode} onValueChange={(v) => update({ aiMode: v as AiMode })}>
        {AI_MODES.map((mode) => (
          <Radio key={mode} value={mode} description={t(`adminConfig.ai.modes.${mode}.description`)}>
            {t(`adminConfig.ai.modes.${mode}.name`)}
          </Radio>
        ))}
      </RadioGroup>

      {form.aiMode === 'PRIVATE' && status && config.aiMode === 'PRIVATE' && (!status.vision || !status.sommelier) && (
        <p className="text-xs text-foreground-500">
          {t(!status.vision ? 'adminConfig.ai.howToEnable' : 'adminConfig.ai.noTextModel')}{' '}
          <code className="rounded bg-default-100 px-1 py-0.5 font-mono">{SCAN_PROFILE_COMMAND}</code>
        </p>
      )}

      {form.aiMode === 'PUBLIC' && (
        <div className="flex flex-col gap-3">
          <RadioGroup
            orientation="horizontal"
            label={t('adminConfig.ai.provider')}
            value={form.aiProvider}
            // A model name and a typed key belong to one provider.
            onValueChange={(v) => update({ aiProvider: v as AiProvider, aiModel: '', apiKey: '' })}
          >
            {AI_PROVIDERS.map((provider) => <Radio key={provider} value={provider}>{AI_PROVIDER_NAMES[provider]}</Radio>)}
          </RadioGroup>
          <p className="text-sm text-foreground-600">{t(`adminConfig.ai.providerNotes.${form.aiProvider}`)}</p>
          <p className="text-sm font-medium">{t(keySet ? 'adminConfig.ai.keySaved' : 'adminConfig.ai.keyMissing')}</p>

          {form.aiProvider === 'OPENROUTER' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" color="primary" variant="bordered" onPress={() => signIn(true)}>{t('adminConfig.ai.signIn')}</Button>
                <Button size="sm" variant="light" onPress={() => signIn(false)}>{t('adminConfig.ai.signInByCode')}</Button>
              </div>
              {signInUrl && (
                <div className="flex flex-col gap-2">
                  <a href={signInUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">
                    {t('adminConfig.ai.openSignIn')}
                  </a>
                  <Input size="sm" variant="bordered" label={t('adminConfig.ai.code')} value={pastedCode} onValueChange={setPastedCode} autoComplete="off" />
                  <Button size="sm" color="primary" className="self-start" isLoading={finishing} isDisabled={!pastedCode.trim()} onPress={() => void finish(pastedCode.trim())}>
                    {t('adminConfig.ai.useCode')}
                  </Button>
                </div>
              )}
            </div>
          )}

          <Input
            type="password"
            size="sm"
            variant="bordered"
            autoComplete="off"
            label={t(form.aiProvider === 'MISTRAL' ? 'adminConfig.ai.mistralKey' : 'adminConfig.ai.openrouterKey')}
            value={form.apiKey}
            onValueChange={(apiKey) => update({ apiKey })}
          />
          {keySet && (
            <Button size="sm" variant="light" color="danger" className="self-start" onPress={removeKey}>
              {t('adminConfig.ai.removeKey')}
            </Button>
          )}
          <Input
            size="sm"
            variant="bordered"
            label={t('adminConfig.ai.model')}
            placeholder={AI_DEFAULT_MODELS[form.aiProvider]}
            value={form.aiModel}
            onValueChange={(aiModel) => update({ aiModel })}
          />
        </div>
      )}

      {form.aiMode !== 'NONE' && (
        <CheckboxGroup
          size="sm"
          label={t('adminConfig.ai.fieldsLabel')}
          description={t('adminConfig.ai.fieldsNote')}
          value={form.aiSommelierFields}
          onValueChange={(v) => update({ aiSommelierFields: SOMMELIER_FIELDS.filter((f) => v.includes(f)) })}
        >
          {SOMMELIER_FIELDS.map((field) => <Checkbox key={field} value={field}>{t(`adminConfig.ai.fields.${field}`)}</Checkbox>)}
        </CheckboxGroup>
      )}

      <SaveBar isDirty={isDirty} isSaving={saving} onSave={() => send(payload())} />
      {stepUp.dialog}
    </ConfigCard>
  );
}
