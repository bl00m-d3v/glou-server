import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useReadOnly } from '@/hooks/useReadOnly';
import { ReadOnlyNotice } from '../ReadOnlyNotice';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('read-only member (#1012)', () => {
  it('is told why nothing can be changed', () => {
    vi.mocked(useReadOnly).mockReturnValueOnce(true);
    render(<ReadOnlyNotice />);
    expect(screen.getByTestId('read-only-notice')).toHaveTextContent('readOnly.notice');
  });

  it('shows nothing to the other members', () => {
    render(<ReadOnlyNotice />);
    expect(screen.queryByTestId('read-only-notice')).toBeNull();
  });
});
