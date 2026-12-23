'use client';
import React from 'react';
import { Switch } from '@heroui/react';
import { Bot } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { configClient, type AdminReauth, type SystemConfigPublic } from '@/lib/config/client';
import { useAdminStepUp } from '@/components/admin/AdminStepUpDialog';
import { notifySuccess } from '@/lib/toast';
import { ConfigCard, SaveBar, useConfigForm, useConfigSaved } from '../shared';
import { useGuardedSave } from '../useGuardedSave';

const toForm = (cfg: SystemConfigPublic) => ({ assistantEnabled: cfg.assistantEnabled });

/** #997: whether members may connect their own AI assistant. */
export function AssistantCard({ config }: { config: SystemConfigPublic }) {
  const { t } = useTranslation();
  const { form, update, reset, isDirty } = useConfigForm(toForm(config));
  const onSaved = useConfigSaved();
  // Letting an outside assistant in is confirmed; switching it off is not.
  const stepUp = useAdminStepUp();
  const { submit, saving } = useGuardedSave(stepUp);

  const save = () => {
    const values = { assistantEnabled: form.assistantEnabled };
    submit(values.assistantEnabled && !config.assistantEnabled, t('adminConfig.stepUp.assistant'), async (reauth?: AdminReauth) => {
      const updated = await configClient.updateAssistant(values, reauth);
      onSaved(updated);
      reset(toForm(updated));
      notifySuccess('adminConfig.assistant.saved');
    });
  };

  return (
    <ConfigCard id="config-assistant" icon={Bot} title={t('adminConfig.assistant.title')} description={t('adminConfig.assistant.description')} isDirty={isDirty}>
      <Switch isSelected={form.assistantEnabled} onValueChange={(v) => update({ assistantEnabled: v })} size="sm">
        {t('adminConfig.assistant.enabled')}
      </Switch>
      <SaveBar isDirty={isDirty} isSaving={saving} onSave={save} />
      {stepUp.dialog}
    </ConfigCard>
  );
}
