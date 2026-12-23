import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from '../LoginForm';

const getOidcStatus = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/useBrowserTabTitle', () => ({ useBrowserTabTitle: () => {} }));
vi.mock('@/hooks/useAuth', () => ({
  useLogin: () => ({ mutate: vi.fn(), isPending: false }),
  useVerify2faLogin: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/lib/config/client', () => ({
  configClient: {
    getSmtpStatus: async () => ({ smtpEnabled: false }),
    getRegistrationStatus: async () => ({ registrationOpen: false }),
    getOidcStatus: () => getOidcStatus(),
  },
}));

describe('LoginForm, external account (#998)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/login');
    getOidcStatus.mockResolvedValue({ enabled: false, name: '' });
  });

  it('offers the identity provider only when one is configured', async () => {
    getOidcStatus.mockResolvedValue({ enabled: true, name: 'Authentik' });
    render(<LoginForm />);
    const link = await screen.findByText('auth.sso.button');
    expect(link.closest('a')).toHaveAttribute('href', '/api/auth/oidc/login');
  });

  it('asks for the two-factor code on the way back from the provider', () => {
    window.history.replaceState(null, '', '/login?sso=2fa');
    render(<LoginForm />);
    expect(screen.getByText('auth.twoFactor.hint')).toBeInTheDocument();
  });

  it('says why the external account was refused', () => {
    window.history.replaceState(null, '', '/login?sso=no-account');
    render(<LoginForm />);
    expect(screen.getByRole('alert')).toHaveTextContent('auth.sso.errors.no-account');
    expect(screen.queryByText('auth.sso.button')).toBeNull();
  });
});
