import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const save = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
vi.mock('@/hooks/useProducts', () => ({ useSetRestockLink: () => save }));
vi.mock('@/components/offline/OfflineBlockedButton', () => ({ useOfflineBlocked: () => false }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

import { RestockLink } from '../RestockLink';

const open = () => screen.queryByRole('link', { name: 'familyDrawer.restock.open' });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (value: string) => fireEvent.change(screen.getByLabelText('familyDrawer.restock.field'), { target: { value } });

describe('RestockLink (FEAT-124-AC4)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens the stored address in another tab, without a referrer', () => {
    render(<RestockLink productId="p1" url="https://shop.example/talbot" />);
    expect(open()).toHaveAttribute('href', 'https://shop.example/talbot');
    expect(open()).toHaveAttribute('target', '_blank');
    expect(open()).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('offers no link for an address that is not http(s)', () => {
    render(<RestockLink productId="p1" url="javascript:alert(1)" />);
    expect(open()).toBeNull();
  });

  it('saves a new address, and refuses another kind', async () => {
    save.mutateAsync.mockResolvedValue(undefined);
    render(<RestockLink productId="p1" url={null} />);
    press('familyDrawer.restock.add');
    type('javascript:alert(1)');
    press('actions.save');
    expect(save.mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText('familyDrawer.restock.invalid')).toBeInTheDocument();

    type(' https://shop.example/talbot ');
    press('actions.save');
    await waitFor(() => expect(save.mutateAsync).toHaveBeenCalledWith({ id: 'p1', url: 'https://shop.example/talbot' }));
  });

  it('removes the address', () => {
    render(<RestockLink productId="p1" url="https://shop.example/talbot" />);
    press('familyDrawer.restock.edit');
    press('familyDrawer.restock.remove');
    expect(save.mutate).toHaveBeenCalledWith({ id: 'p1', url: null }, expect.anything());
  });
});
