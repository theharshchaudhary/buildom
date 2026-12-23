import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatNpr, translate, type Locale } from '@buildom/shared';
import { useContent } from './content';
import { storage } from './storage';

const KEY = 'buildom.locale';

interface I18n {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  npr: (amount: number) => string;
  /** Picks nameNe or nameEn from a record that has both. */
  name: (r: { nameEn: string; nameNe: string }) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    storage.get(KEY).then((v) => {
      if (v === 'en' || v === 'ne') setLocaleState(v);
    });
  }, []);

  // Wording staff change is picked up by drawing every screen again.
  const content = useContent();

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    void storage.set(KEY, l);
  }, []);

  const value = useMemo<I18n>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => translate(locale, key, params),
      npr: (amount) => formatNpr(amount, locale),
      name: (r) => (locale === 'ne' ? r.nameNe : r.nameEn),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, setLocale, content],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n outside I18nProvider');
  return ctx;
}
