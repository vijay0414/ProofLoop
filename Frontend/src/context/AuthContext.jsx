import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';

const TOKEN_KEY = 'proofloop-token';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [isInitializing, setIsInitializing] = useState(Boolean(token));

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      if (!token) {
        setIsInitializing(false);
        return;
      }

      try {
        const res = await authService.getCurrentUser();
        if (active) {
          setUser(res?.data?.user ?? res?.data ?? null);
        }
      } catch {
        // Clear stale or invalid token silently on boot
        if (active) {
          setUser(null);
          setToken(null);
          try {
            window.localStorage.removeItem(TOKEN_KEY);
          } catch {
            // ignore storage errors
          }
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    }

    hydrateSession();
    return () => {
      active = false;
    };
  }, [token]);

  const login = useCallback(async (credentials) => {
    const res = await authService.login(credentials);
    const nextToken = res?.data?.token ?? null;
    const nextUser = res?.data?.user ?? null;

    if (nextToken) {
      try {
        window.localStorage.setItem(TOKEN_KEY, nextToken);
      } catch {
        // ignore storage errors
      }
      setToken(nextToken);
    }
    if (nextUser) {
      setUser(nextUser);
    }
    return res;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await authService.register(payload);
    return res;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await authService.logout();
      }
    } catch {
      // Proceed with local sign-out even if API logout route is unavailable
    } finally {
      setUser(null);
      setToken(null);
      try {
        window.localStorage.removeItem(TOKEN_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, [token]);

  const value = useMemo(
    () => ({
      user,
      token,
      role: user?.role ?? null,
      isAuthenticated: Boolean(user && token),
      isInitializing,
      login,
      register,
      logout,
    }),
    [user, token, isInitializing, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
