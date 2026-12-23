import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_BRAND, applyBrandColors, messages, setAppName, setTextOverrides, type AppContent, type ListKind } from '@buildom/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api } from './api';

const KEY = 'buildom.content';
/** How long the splash screen may wait for the newest content: longer the very first time, when nothing is saved yet. */
const WAIT_MS = 1000;
const FIRST_WAIT_MS = 4000;
const REFRESH_MS = 5 * 60_000;

/** The built-in choices, for a phone that has never reached the server. */
function builtIn(): AppContent {
  const list = (kind: ListKind, en: Record<string, string>, ne: Record<string, string>) =>
    Object.keys(en).map((key) => ({ list: kind, key, nameEn: en[key], nameNe: ne[key], icon: 'ellipse-outline', active: true }));
  const { en, ne } = messages;
  return {
    texts: { en: {}, ne: {} },
    brand: DEFAULT_BRAND,
    lists: [
      ...list('MATERIAL', en.shop.category, ne.shop.category),
      ...list('PROJECT_TYPE', en.project.type, ne.project.type),
      ...list('PAYMENT_METHOD', en.money.methods, ne.money.methods),
    ],
    faqs: [],
    pages: [],
    banners: [],
    gateways: [],
    // Splitting a price needs the server's rule, so it is off until that is known.
    milestoneMinAmount: Infinity,
  };
}

interface ContentState {
  content: AppContent;
  refresh: () => Promise<void>;
}
const ContentContext = createContext<ContentState | null>(null);

function applyWording(c: AppContent) {
  setTextOverrides(c.texts);
  setAppName({ en: c.brand.appName, ne: c.brand.appNameNe });
}

/**
 * Everything staff set in the admin panel. The last copy is kept on the phone, so the app opens
 * with it even offline. Wording, lists and banners change while the app is open; colours change
 * the next time it starts, so nothing someone is typing is lost.
 */
export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<AppContent | null>(null);
  const saved = useRef('');
  const checkedAt = useRef(0);

  const load = useCallback(async () => {
    const fresh = await api<AppContent>('GET', '/content', { auth: false });
    checkedAt.current = Date.now();
    const text = JSON.stringify(fresh);
    if (text === saved.current) return null;
    saved.current = text;
    void AsyncStorage.setItem(KEY, text).catch(() => {});
    return fresh;
  }, []);

  const show = useCallback((c: AppContent) => {
    applyWording(c);
    setContent(c);
  }, []);
  const refresh = useCallback(async () => {
    try {
      const fresh = await load();
      if (fresh) show(fresh);
    } catch {
      // Offline: keep what we have.
    }
  }, [load, show]);

  useEffect(() => {
    let started = false;
    const start = (c: AppContent) => {
      if (started) return;
      started = true;
      applyBrandColors(c.brand.primary, c.brand.accent);
      show(c);
    };
    void (async () => {
      let old: AppContent | null = null;
      try {
        const text = await AsyncStorage.getItem(KEY);
        if (text) {
          old = JSON.parse(text) as AppContent;
          saved.current = text;
        }
      } catch {
        // A broken copy is replaced by the next download.
      }
      const timer = setTimeout(() => start(old ?? builtIn()), old ? WAIT_MS : FIRST_WAIT_MS);
      try {
        const fresh = await load();
        clearTimeout(timer);
        if (started && fresh) show(fresh);
        else start(fresh ?? old ?? builtIn());
      } catch {
        clearTimeout(timer);
        start(old ?? builtIn());
      }
    })();
  }, [load, show]);

  useEffect(() => {
    const again = () => {
      if (Date.now() - checkedAt.current > 60_000) void refresh();
    };
    const sub = AppState.addEventListener('change', (s) => s === 'active' && again());
    const timer = setInterval(() => AppState.currentState === 'active' && again(), REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);

  const value = useMemo(() => content && { content, refresh }, [content, refresh]);
  if (!value) return null;
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

function useContentState() {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent outside ContentProvider');
  return ctx;
}
export const useContent = () => useContentState().content;
export const useRefreshContent = () => useContentState().refresh;
