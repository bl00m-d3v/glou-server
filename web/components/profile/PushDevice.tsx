'use client';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Switch } from '@heroui/react';
import { client } from '@/lib/api';
import { currentSubscription, pushSupported, subscribeDevice, unsubscribeDevice } from '@/lib/push';
import { notifyError, notifySuccess } from '@/lib/toast';
import { PHONE_TARGET } from '@/components/ui/touchTarget';

/** #1006: notifications of this browser or installed app, turned on per device. */
export function PushDevice({ available }: { available: boolean }) {
  const { t } = useTranslation();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const supported = pushSupported();

  useEffect(() => {
    if (!supported) return;
    void currentSubscription().then((subscription) => setOn(subscription !== null)).catch(() => setOn(false));
  }, [supported]);

  if (!available) return null;

  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) await subscribeDevice();
      else await unsubscribeDevice();
      setOn(next);
    } catch (error) {
      notifyError(error instanceof Error && error.message === 'PUSH_DENIED' ? 'notifications.push.denied' : 'notifications.push.failed');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    try {
      const { data } = await client.post<{ success: boolean }>('/user/notifications/test/push', {});
      if (data.success) notifySuccess('notifications.channels.testSuccess');
      else notifyError('notifications.push.failed');
    } catch (error) {
      notifyError('notifications.push.failed', undefined, error);
    }
  };

  return (
    <div className="flex items-start justify-between gap-3 mb-5">
      <div className="flex-1">
        <p className="text-sm font-medium">{t('notifications.push.title')}</p>
        <p className="text-xs text-foreground-400">{t(supported ? 'notifications.push.description' : 'notifications.push.unsupported')}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {on && <Button size="sm" variant="flat" onPress={test} className={PHONE_TARGET}>{t('notifications.channels.test')}</Button>}
        <Switch size="sm" isSelected={on} isDisabled={!supported || busy} onValueChange={toggle} aria-label={t('notifications.push.title')} classNames={{ base: PHONE_TARGET }} />
      </div>
    </div>
  );
}
