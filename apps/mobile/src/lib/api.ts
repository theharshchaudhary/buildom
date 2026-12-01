import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * API base URL. Set EXPO_PUBLIC_API_URL for a real device (your computer's LAN IP),
 * e.g. EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api/v1
 * Defaults: the Expo dev server's host for Expo Go, 10.0.2.2 for the Android emulator.
 */
function defaultBaseUrl() {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:4000/api/v1`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000/api/v1' : 'http://localhost:4000/api/v1';
}
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? defaultBaseUrl();
export const MEDIA_BASE = API_URL.replace(/\/api\/v1\/?$/, '');

export const mediaUrl = (path: string | null | undefined) => (path ? `${MEDIA_BASE}${path}` : undefined);

/** Error from the API: `message` is an i18n key; `fields` maps form fields to i18n keys. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

interface TokenStore {
  getAccess(): string | null;
  refresh(): Promise<string | null>;
}
let tokens: TokenStore | null = null;
/** AuthProvider registers itself so requests can attach and refresh tokens. */
export const registerTokenStore = (t: TokenStore | null) => {
  tokens = t;
};

type Options = { body?: unknown; form?: FormData; auth?: boolean; query?: Record<string, unknown> };

export async function api<T>(method: string, path: string, opts: Options = {}): Promise<T> {
  const qs = opts.query
    ? '?' +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  const send = (token: string | null) => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(API_URL + path + qs, {
      method,
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  };

  const useAuth = opts.auth !== false && tokens !== null;
  let res: Response;
  try {
    res = await send(useAuth ? tokens!.getAccess() : null);
    if (res.status === 401 && useAuth) {
      const fresh = await tokens!.refresh();
      if (fresh) res = await send(fresh);
    }
  } catch {
    throw new ApiError(0, 'NETWORK', 'common.offline');
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? 'UNKNOWN', e?.message ?? 'common.somethingWrong', e?.fields);
  }
  return data as T;
}
