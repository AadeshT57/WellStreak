import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, setSessionExpiredHandler, tokenStore, unwrap } from '@/lib/api';

const AuthContext = createContext(null);
const ACTIVE_ROLE_KEY = 'fs_active_role';

/**
 * Global session state. `activeRole` is purely a UI context (which dashboard/navigation to show);
 * the backend authorises every request independently.
 */
export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous
  const [account, setAccount] = useState(null); // { user, profile, professional, gyms }
  const [activeRole, setActiveRoleState] = useState(() => localStorage.getItem(ACTIVE_ROLE_KEY) || 'member');

  const loadMe = useCallback(async () => {
    const me = unwrap(await api.get('/users/me'));
    setAccount(me);
    setStatus('authenticated');
    return me;
  }, []);

  const clearSession = useCallback(() => {
    tokenStore.clear();
    setAccount(null);
    setStatus('anonymous');
    queryClient.clear();
  }, [queryClient]);

  // Restore the session from the httpOnly refresh cookie on first load.
  useEffect(() => {
    let cancelled = false;
    setSessionExpiredHandler(() => clearSession());
    refreshSession()
      .then(() => !cancelled && loadMe())
      .catch(() => !cancelled && setStatus('anonymous'));
    return () => {
      cancelled = true;
    };
  }, [loadMe, clearSession]);

  const startSession = useCallback(
    async (session) => {
      tokenStore.set(session.accessToken);
      return loadMe();
    },
    [loadMe],
  );

  const login = useCallback(async (credentials) => startSession(unwrap(await api.post('/auth/login', credentials))), [startSession]);
  const register = useCallback(async (payload) => startSession(unwrap(await api.post('/auth/register', payload))), [startSession]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const roles = useMemo(() => account?.user?.roles || [], [account]);

  const setActiveRole = useCallback(
    (role) => {
      if (!roles.includes(role)) return;
      localStorage.setItem(ACTIVE_ROLE_KEY, role);
      setActiveRoleState(role);
    },
    [roles],
  );

  // Fall back to "member" if the stored role is no longer held by this account.
  const effectiveRole = roles.includes(activeRole) ? activeRole : roles.includes('member') ? 'member' : roles[0];

  const value = useMemo(
    () => ({
      status,
      user: account?.user || null,
      profile: account?.profile || null,
      professional: account?.professional || {},
      gyms: account?.gyms || [],
      roles,
      hasRole: (r) => roles.includes(r),
      adminCan: (permission) => roles.includes('admin') && (account?.user?.adminPermissions || []).includes(permission),
      activeRole: effectiveRole,
      setActiveRole,
      login,
      register,
      logout,
      refreshMe: loadMe,
      startSession,
      timezone: account?.profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
    [status, account, roles, effectiveRole, setActiveRole, login, register, logout, loadMe, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
