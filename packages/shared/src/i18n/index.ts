import { en, type Messages } from './en';
import { ne } from './ne';
import type { Locale } from '../domain/enums';

export { en, ne, type Messages };

export const messages: Record<Locale, Messages> = { en, ne };

/** Look up a dotted key like "auth.login" and fill {{placeholders}}. Falls back to English, then to the key. */
export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const lookup = (m: unknown, k = key): string | undefined => {
    const v = k.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], m);
    return typeof v === 'string' ? v : undefined;
  };
  // "1 quote", not "1 quotes": a key may have a singular twin ending in One.
  const one = params?.count === 1 ? lookup(messages[locale], `${key}One`) : undefined;
  const raw = one ?? lookup(messages[locale]) ?? lookup(messages.en) ?? key;
  if (!params) return raw;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, p: string) =>
    params[p] !== undefined ? String(params[p]) : `{{${p}}}`,
  );
}

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

/** Format NPR amounts with Nepali grouping (1,00,000) and digits for the locale. */
export function formatNpr(amount: number, locale: Locale): string {
  const s = Math.round(amount).toString();
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3;
  const digits = locale === 'ne' ? grouped.replace(/\d/g, (d) => DEVANAGARI_DIGITS[+d]) : grouped;
  return translate(locale, 'common.npr', { amount: digits });
}
