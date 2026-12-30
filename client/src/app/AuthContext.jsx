import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, unwrap } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined = checking session, null = signed out, object = signed in.
  const [user, setUser] = useState(undefined);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((payload) => {
        const me = unwrap(payload)?.user || unwrap(payload);
        if (!cancelled) setUser(me?.id && me?.role ? me : null);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    api
      .health()
      .then((h) => {
        if (!cancelled) setHealth(h);
      })
      .catch(() => {});
    const onUnauthorized = () => setUser(null);
    window.addEventListener('gims:unauthorized', onUnauthorized);
    return () => {
      cancelled = true;
      window.removeEventListener('gims:unauthorized', onUnauthorized);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const payload = await api.login(credentials);
    const signedIn = unwrap(payload)?.user || unwrap(payload);
    setUser(signedIn);
    api
      .health()
      .then(setHealth)
      .catch(() => {});
    return signedIn;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* cookie already gone */
    }
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const payload = await api.me();
    const me = unwrap(payload)?.user || unwrap(payload);
    setUser(me);
    return me;
  }, []);

  const value = useMemo(
    () => ({
      user,
      health,
      login,
      logout,
      refreshUser,
      setUser,
      isAdmin: user?.role === 'admin',
      isTeacher: user?.role === 'teacher',
      isStudent: user?.role === 'student',
      demo: Boolean(health?.demo || user?.demo),
    }),
    [user, health, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
