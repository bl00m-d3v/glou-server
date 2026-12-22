import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// The images published under the old name announce the move to bl00m-d3v;
// the banner can be hidden for the browser session, never for good.

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }));

import { ImageMoveBanner, IMAGE_MOVE_DISMISSED_KEY } from '../ImageMoveBanner';

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('ImageMoveBanner', () => {
  it('shows the message, a link to the new repository and a way to hide it, in an image published under the old name', () => {
    vi.stubEnv('NEXT_PUBLIC_GLOU_IMAGE', 'ghcr.io/jackthomasanderson/glou-server-web');
    render(<ImageMoveBanner />);
    expect(screen.getByRole('status')).toHaveTextContent('imageMove.message');
    expect(screen.getByRole('link', { name: 'imageMove.link' })).toHaveAttribute('href', 'https://github.com/bl00m-d3v/glou-server');
    expect(screen.getByRole('button', { name: 'imageMove.dismiss' })).toBeInTheDocument();
  });

  it('shows nothing in an image published under the new name, nor in a local or e2e build', () => {
    vi.stubEnv('NEXT_PUBLIC_GLOU_IMAGE', 'ghcr.io/bl00m-d3v/glou-server-web');
    const moved = render(<ImageMoveBanner />);
    expect(moved.queryByRole('status')).toBeNull();
    moved.unmount();

    vi.stubEnv('NEXT_PUBLIC_GLOU_IMAGE', '');
    render(<ImageMoveBanner />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('stays hidden for the session once dismissed, and never writes to localStorage', () => {
    vi.stubEnv('NEXT_PUBLIC_GLOU_IMAGE', 'ghcr.io/jackthomasanderson/glou-server-web');
    const first = render(<ImageMoveBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'imageMove.dismiss' }));
    expect(screen.queryByRole('status')).toBeNull();
    first.unmount();

    const reload = render(<ImageMoveBanner />);
    expect(reload.queryByRole('status')).toBeNull();
    expect(sessionStorage.getItem(IMAGE_MOVE_DISMISSED_KEY)).toBe('1');
    expect(localStorage.length).toBe(0);
    reload.unmount();

    // A new browser session (sessionStorage empty) shows it again.
    sessionStorage.clear();
    render(<ImageMoveBanner />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('hides for the page even when the browser stores nothing', () => {
    vi.stubEnv('NEXT_PUBLIC_GLOU_IMAGE', 'ghcr.io/jackthomasanderson/glou-server-web');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<ImageMoveBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'imageMove.dismiss' }));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
