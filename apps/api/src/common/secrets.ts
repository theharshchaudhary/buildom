import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import type { ChannelField } from '@buildom/shared';
import { config } from '../config';
import { badRequest } from './errors';

/** Passwords and keys staff enter in the admin panel, encrypted before they reach the database. */
const KEY = Buffer.from(hkdfSync('sha256', config.jwtRefreshSecret, '', 'buildom-channel-secrets', 32));

export function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
/** Null when it was saved under another server secret; staff then have to enter it again. */
export function decrypt(stored: string): string | null {
  try {
    const b = Buffer.from(stored, 'base64');
    const d = createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Settings for an outside service: a switch, plain values and encrypted secrets. */
export interface StoredService {
  enabled: boolean;
  values: Record<string, string>;
  secrets: Record<string, string>;
}
export interface LoadedService {
  enabled: boolean;
  /** Everything required is filled in and readable. */
  ready: boolean;
  /** Secrets included. Never return this from an endpoint. */
  values: Record<string, string>;
}
type Fields = Record<string, ChannelField & { options?: readonly { value: string }[] }>;

export function openService(fields: Fields, s: StoredService | undefined): LoadedService {
  const values: Record<string, string> = {};
  for (const [k, f] of Object.entries(fields)) {
    const v = f.secret ? (s?.secrets[k] ? decrypt(s.secrets[k]) : null) : s?.values[k];
    if (v) values[k] = v;
    else if (f.default !== undefined) values[k] = f.default;
  }
  return { enabled: s?.enabled ?? false, ready: Object.entries(fields).every(([k, f]) => !f.required || values[k]), values };
}

/** For the panel. Secrets are only reported as present or not. */
export function viewService(fields: Fields, { enabled, ready, values }: LoadedService) {
  const shown: Record<string, { value?: string; saved: boolean }> = {};
  for (const [k, f] of Object.entries(fields)) shown[k] = f.secret ? { saved: !!values[k] } : { value: values[k] ?? '', saved: !!values[k] };
  return { enabled, ready, fields: shown };
}

const invalid = (field: string, message: string) => badRequest('INVALID_CHANNEL', 'common.somethingWrong', { [field]: message });

/** Checks what staff entered. An empty secret keeps the saved one, since the panel never shows it. */
export function nextService(fields: Fields, old: StoredService | undefined, input: { enabled: boolean; values: Record<string, string> }): { next: StoredService; opened: LoadedService } {
  const next: StoredService = { enabled: input.enabled, values: {}, secrets: { ...old?.secrets } };
  for (const [k, f] of Object.entries(fields)) {
    const v = (input.values[k] ?? '').trim();
    if (f.type === 'number' && v && !/^\d{1,6}$/.test(v)) throw invalid(k, `${f.label} must be a whole number.`);
    if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw invalid(k, `${f.label} must be an email address.`);
    if (f.options && v && !f.options.some((o) => o.value === v)) throw invalid(k, `Choose one of the options for ${f.label}.`);
    if (f.secret) {
      if (v) next.secrets[k] = encrypt(v);
    } else if (v) next.values[k] = v;
  }
  const opened = openService(fields, next);
  if (next.enabled && !opened.ready) {
    const missing = Object.entries(fields).find(([k, f]) => f.required && !opened.values[k])!;
    throw invalid(missing[0], `Fill in ${missing[1].label} before turning this on.`);
  }
  return { next, opened };
}
