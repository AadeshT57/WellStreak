import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const me = (roles) => ({ data: { success: true, data: { user: { _id: 'u1', name: 'Arjun', roles }, profile: { timezone: 'Asia/Kolkata' }, professional: {}, gyms: [] } } });

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const refreshSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({
  api: apiMock,
  refreshSession,
  setSessionExpiredHandler: vi.fn(),
  tokenStore: { get: vi.fn(), set: vi.fn(), clear: vi.fn() },
  unwrap: (res) => res.data.data,
}));

function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }) => (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useAuth(), { wrapper });
}

describe('AuthContext', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.post.mockReset();
    refreshSession.mockReset();
  });

  it('is anonymous when there is no refresh cookie', async () => {
    refreshSession.mockRejectedValue(new Error('no session'));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.user).toBeNull();
  });

  it('restores the session and exposes every role on the single account', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't' });
    apiMock.get.mockResolvedValue(me(['member', 'trainer']));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.roles).toEqual(['member', 'trainer']);
    expect(result.current.hasRole('trainer')).toBe(true);
    expect(result.current.hasRole('admin')).toBe(false);
    expect(result.current.activeRole).toBe('member');
    expect(result.current.timezone).toBe('Asia/Kolkata');
  });

  it('switches between roles the account holds and persists the choice', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't' });
    apiMock.get.mockResolvedValue(me(['member', 'trainer']));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    act(() => result.current.setActiveRole('trainer'));
    expect(result.current.activeRole).toBe('trainer');
    expect(localStorage.getItem('fs_active_role')).toBe('trainer');
  });

  it('refuses to switch to a role the account does not hold', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't' });
    apiMock.get.mockResolvedValue(me(['member']));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    act(() => result.current.setActiveRole('admin'));
    expect(result.current.activeRole).toBe('member');
    expect(localStorage.getItem('fs_active_role')).toBeNull();
  });

  it('falls back to member when a stored role is no longer held', async () => {
    localStorage.setItem('fs_active_role', 'gym_owner');
    refreshSession.mockResolvedValue({ accessToken: 't' });
    apiMock.get.mockResolvedValue(me(['member', 'nutritionist']));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.activeRole).toBe('member');
  });

  it('clears the session on logout even if the request fails', async () => {
    refreshSession.mockResolvedValue({ accessToken: 't' });
    apiMock.get.mockResolvedValue(me(['member']));
    apiMock.post.mockRejectedValue(new Error('network'));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await act(async () => {
      await result.current.logout().catch(() => {});
    });
    expect(result.current.status).toBe('anonymous');
    expect(result.current.user).toBeNull();
  });
});
