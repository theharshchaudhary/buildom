import { en, type Messages } from './en';
import { ne } from './ne';
import type { Locale } from '../domain/enums';

export { en, ne, type Messages };

export const messages: Record<Locale, Messages> = { en, ne };

/** Wording staff changed in the admin panel, by dotted key. */
let overrides: Record<Locale, Record<string, string>> = { en: {}, ne: {} };
export function setTextOverrides(next: { en: Record<string, string>; ne: Record<string, string> }) {
  overrides = next;
}

/** The name in the built-in wording is swapped for the one staff chose. */
const ORIGINAL_NAME: Record<Locale, RegExp> = { en: /Buildom/g, ne: /बिल्डम/g };
let appName: Record<Locale, string> | null = null;
export function setAppName(names: { en: string; ne: string }) {
  appName = names.en === 'Buildom' && names.ne === 'बिल्डम' ? null : names;
}

function builtIn(locale: Locale, key: string): string | undefined {
  const v = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], messages[locale]);
  if (typeof v !== 'string') return undefined;
  const name = appName?.[locale];
  return name ? v.replace(ORIGINAL_NAME[locale], () => name) : v;
}

/** Look up a dotted key like "auth.login" and fill {{placeholders}}. Falls back to English, then to the key. */
export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const lookup = (l: Locale, k = key): string | undefined => (Object.hasOwn(overrides[l], k) ? overrides[l][k] : builtIn(l, k));
  // "1 quote", not "1 quotes": a key may have a singular twin ending in One.
  const one = params?.count === 1 ? lookup(locale, `${key}One`) : undefined;
  const raw = one ?? lookup(locale) ?? lookup('en') ?? key;
  if (!params) return raw;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, p: string) =>
    params[p] !== undefined ? String(params[p]) : `{{${p}}}`,
  );
}

/** Parts of the wording that have their own page in the admin panel. */
const ELSEWHERE = ['support.faq.', 'money.methods.', 'shop.category.', 'project.type.', 'project.stage.', 'common.appName', 'common.tagline', 'notifications.announcement.'];

/** Every text staff can change, with the built-in wording. */
export function editableTexts(): { key: string; en: string; ne: string }[] {
  const out: { key: string; en: string; ne: string }[] = [];
  const walk = (node: object, path: string) => {
    for (const [k, v] of Object.entries(node)) {
      const key = path ? `${path}.${k}` : k;
      if (typeof v !== 'string') walk(v as object, key);
      else if (!ELSEWHERE.some((p) => key.startsWith(p))) out.push({ key, en: builtIn('en', key) ?? v, ne: builtIn('ne', key) ?? '' });
    }
  };
  walk(en, '');
  return out;
}

const PLACEHOLDER = /\{\{(\w+)\}\}/g;
export const placeholdersIn = (text: string) => [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))];

/** Why a new wording can't be used, or null. A misspelt {{amount}} would show up as is in the app. */
export function textProblem(key: string, text: string): string | null {
  const known = builtIn('en', key);
  if (known === undefined) return 'This text no longer exists.';
  if (!text.trim()) return 'The text cannot be empty. Use the original instead.';
  const allowed = placeholdersIn(known);
  const wrong = placeholdersIn(text).find((p) => !allowed.includes(p));
  if (wrong) return `{{${wrong}}} is not available here.${allowed.length ? ` You can use ${allowed.map((p) => `{{${p}}}`).join(', ')}.` : ''}`;
  const lost = allowed.find((p) => !placeholdersIn(text).includes(p));
  if (lost) return `Keep {{${lost}}} in the text. The app fills it in.`;
  return null;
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
