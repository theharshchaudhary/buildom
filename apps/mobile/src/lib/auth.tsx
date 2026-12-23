import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, registerTokenStore } from './api';
import { clearCarts } from './cart';
import { pushTokenForLogout } from './push';
import { storage } from './storage';
import type { AuthResponse, SessionUser } from './types';

const KEY = 'buildom.session';

interface Session {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

interface AuthState {
  ready: boolean;
  user: SessionUser | null;
  /** Changes on login and on every renewal; null when logged out. */
  sessionKey: string | null;
  signIn: (res: AuthResponse) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (patch: Partial<SessionUser>) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  const refreshing = useRef<Promise<string | null> | null>(null);

  const qc = useQueryClient();
  const persist = useCallback(async (s: Session | null) => {
    // Nothing one person loaded may show up for the next one on this phone.
    if (s?.user.id !== sessionRef.current?.user.id) {
      qc.clear();
      clearCarts();
    }
    sessionRef.current = s;
    setSession(s);
    if (s) await storage.set(KEY, JSON.stringify(s));
    else await storage.remove(KEY);
  }, [qc]);

  useEffect(() => {
    storage
      .get(KEY)
      .then((raw) => {
        if (raw) {
          const s = JSON.parse(raw) as Session;
          sessionRef.current = s;
          setSession(s);
        }
      })
      .finally(() => setReady(true));
  }, []);

  // Let the API client read and refresh tokens. Concurrent 401s share one refresh.
  useEffect(() => {
    registerTokenStore({
      getAccess: () => sessionRef.current?.accessToken ?? null,
      refresh: () => {
        const current = sessionRef.current;
        if (!current) return Promise.resolve(null);
        refreshing.current ??= api<AuthResponse>('POST', '/auth/refresh', {
          body: { refreshToken: current.refreshToken },
          auth: false,
        })
          .then(async (res) => {
            await persist(res);
            return res.accessToken;
          })
          .catch(async () => {
            await persist(null); // refresh failed: back to login
            return null;
          })
          .finally(() => {
            refreshing.current = null;
          });
        return refreshing.current;
      },
    });
    return () => registerTokenStore(null);
  }, [persist]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user: session?.user ?? null,
      sessionKey: session?.refreshToken ?? null,
      signIn: (res) => persist(res),
      signOut: async () => {
        const s = sessionRef.current;
        if (s) await api('POST', '/auth/logout', { body: { refreshToken: s.refreshToken, pushToken: pushTokenForLogout() }, auth: false }).catch(() => {});
        await persist(null);
      },
      updateUser: (patch) => {
        const s = sessionRef.current;
        if (s) void persist({ ...s, user: { ...s.user, ...patch } });
      },
    }),
    [ready, session, persist],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
