'use client';
import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useBrowserTabTitle } from '@/hooks/useBrowserTabTitle';
import { Button, Input, Card, CardBody, Link, Checkbox } from '@heroui/react';
import NextLink from 'next/link';
import { useLogin, useVerify2faLogin } from '@/hooks/useAuth';
import { useHasMounted } from '@/hooks/useHasMounted';
import { configClient } from '@/lib/config/client';
import { authErrorMessage } from '@/lib/auth/error-message';
import { TwoFactorCodeInput } from './TwoFactorCodeInput';

const createLoginSchema = (t: (key: string) => string) =>
  z.object({
    identifier: z.string().min(1, t('auth.errors.VALIDATION_ERROR')),
    password: z.string().min(1, t('auth.errors.VALIDATION_ERROR')),
  });

// #998: what the identity provider's callback says in `?sso=`.
const SSO_ERRORS = ['failed', 'no-account', 'unverified'];

function ssoOutcome(): string | null {
  return typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sso');
}

export function LoginForm() {
  const { t } = useTranslation('common');
  useBrowserTabTitle(t('auth.pageTitleLogin'));
  const hasMounted = useHasMounted();

  const loginSchema = createLoginSchema(t);
  type LoginFormValues = z.infer<typeof loginSchema>;

  const [apiError, setApiError] = useState<string | null>(() => {
    const outcome = ssoOutcome();
    return outcome && SSO_ERRORS.includes(outcome) ? t(`auth.sso.errors.${outcome}`) : null;
  });
  // An account with two-factor on still types its code after the identity provider.
  const [step, setStep] = useState<'login' | '2fa'>(() => (ssoOutcome() === '2fa' ? '2fa' : 'login'));
  const [providerName, setProviderName] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);
  const [smtpEnabled, setSmtpEnabled] = useState(false);
  // Optimistic until the server says otherwise, so a failed lookup never hides signup on an open instance.
  const [registrationOpen, setRegistrationOpen] = useState(true);

  const loginMutation = useLogin();
  const verifyMutation = useVerify2faLogin();

  useEffect(() => {
    configClient.getSmtpStatus().then(({ smtpEnabled: enabled }) => setSmtpEnabled(enabled)).catch(() => {});
    configClient.getRegistrationStatus().then(({ registrationOpen: open }) => setRegistrationOpen(open)).catch(() => {});
    configClient.getOidcStatus().then(({ enabled, name }) => setProviderName(enabled ? name : null)).catch(() => {});
  }, []);

  const { control, handleSubmit, formState: { errors } } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const onSubmit = (data: LoginFormValues) => {
    setApiError(null);
    loginMutation.mutate({ ...data, rememberMe }, {
      onSuccess: (res: { requires2fa?: boolean }) => {
        if (res?.requires2fa) setStep('2fa');
      },
      onError: (error) => {
        setApiError(authErrorMessage(t, error));
      },
    });
  };

  const handle2faSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || code.length < 6) return;
    setApiError(null);
    verifyMutation.mutate({ code, trustDevice }, {
      onError: (error) => {
        setApiError(authErrorMessage(t, error));
      },
    });
  };

  const isPending = loginMutation.isPending || verifyMutation.isPending;

  if (!hasMounted) return null;

  return (
    <Card radius="lg" shadow="sm" className="max-w-sm w-full mx-auto border border-divider">
      <CardBody className="px-6 py-8 flex flex-col gap-5">
        <div className="text-center mb-2">
          <h1 className="text-2xl font-bold">{t('app.name')}</h1>
          <p className="text-sm text-foreground-500 mt-1">{t('auth.tagline')}</p>
        </div>

        {apiError && (
          <div role="alert" className="bg-danger-50 border border-danger-200 text-danger text-sm rounded-lg px-4 py-3">
            {apiError}
          </div>
        )}

        {step === '2fa' ? (
          <form onSubmit={handle2faSubmit} className="flex flex-col gap-4" noValidate>
            <p className="text-sm text-center text-foreground-600">
              {t('auth.twoFactor.hint')}
            </p>
            <TwoFactorCodeInput
              label={t('auth.twoFactor.codeLabel')}
              value={code}
              onValueChange={setCode}
              allowBackupCode
              isRequired
              isDisabled={isPending}
              autoFocus
            />
            <Checkbox
              isSelected={trustDevice}
              onValueChange={setTrustDevice}
              size="sm"
              isDisabled={isPending}
            >
              <span className="text-sm">{t('auth.trustDevice')}</span>
            </Checkbox>
            <Button
              type="submit"
              color="primary"
              variant="solid"
              size="md"
              radius="md"
              fullWidth
              isLoading={isPending}
              isDisabled={isPending || code.length < 6}
              spinnerPlacement="start"
            >
              {t('auth.twoFactor.verify')}
            </Button>
            <Button variant="light" color="default" size="sm" onClick={() => setStep('login')} isDisabled={isPending}>
              {t('auth.twoFactor.back')}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <Controller
              name="identifier"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label={t('auth.identifier')}
                  autoComplete="username"
                  variant="bordered"
                  size="md"
                  radius="md"
                  labelPlacement="outside"
                  isRequired
                  isInvalid={!!errors.identifier}
                  errorMessage={errors.identifier?.message}
                  isDisabled={isPending}
                />
              )}
            />
            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  type="password"
                  label={t('auth.passwordLabel')}
                  autoComplete="current-password"
                  variant="bordered"
                  size="md"
                  radius="md"
                  labelPlacement="outside"
                  isRequired
                  isInvalid={!!errors.password}
                  errorMessage={errors.password?.message}
                  isDisabled={isPending}
                />
              )}
            />
            <Checkbox
              isSelected={rememberMe}
              onValueChange={setRememberMe}
              size="sm"
              isDisabled={isPending}
            >
              <span className="text-sm">{t('auth.rememberMe')}</span>
            </Checkbox>
            <Button
              type="submit"
              color="primary"
              variant="solid"
              size="md"
              radius="md"
              fullWidth
              isLoading={isPending}
              isDisabled={isPending}
              spinnerPlacement="start"
              className="mt-1"
            >
              {t('auth.loginCta')}
            </Button>
            {providerName && (
              // A full page load: the API redirects to the identity provider.
              <Button as="a" href="/api/auth/oidc/login" variant="bordered" size="md" radius="md" fullWidth isDisabled={isPending}>
                {t('auth.sso.button', { provider: providerName })}
              </Button>
            )}
            <div className="flex justify-between items-center text-sm">
              {registrationOpen ? (
                <Link as={NextLink} href="/register" size="sm" color="primary">
                  {t('auth.registerLink')}
                </Link>
              ) : (
                <span className="text-foreground-400 text-xs">{t('auth.registrationClosedHint')}</span>
              )}
              {smtpEnabled ? (
                <Link as={NextLink} href="/forgot-password" size="sm" color="foreground" className="text-foreground-400 hover:text-primary">
                  {t('forgotPassword.link')}
                </Link>
              ) : (
                <span className="text-foreground-400 text-xs">{t('forgotPassword.noSmtpHint')}</span>
              )}
            </div>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
