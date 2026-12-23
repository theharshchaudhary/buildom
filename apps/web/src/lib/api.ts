import 'server-only';
import { translate } from '@buildom/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ACCESS_COOKIE, API_URL } from './session';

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

type Query = Record<string, string | number | boolean | undefined | null>;

/**
 * Calls the Buildom API with the signed-in staff member's token. Server-side only.
 * A 401 means the session is gone (proxy.ts already tried to refresh), so go to login.
 */
export async function api<T>(method: string, path: string, opts: { body?: unknown; form?: FormData; query?: Query } = {}): Promise<T> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const qs = opts.query
    ? '?' +
      new URLSearchParams(
        Object.entries(opts.query)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => [k, String(v)]),
      ).toString()
    : '';
  const res = await fetch(`${API_URL}${path}${qs}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    cache: 'no-store',
  });
  if (res.status === 401) redirect('/admin/login');
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? 'UNKNOWN', e?.message ?? 'common.somethingWrong', e?.fields);
  }
  return data as T;
}

/** Plain-English message for a failed action, for the staff UI. */
export function describeError(e: unknown): string {
  if (!(e instanceof ApiError)) return 'The API could not be reached. Check that it is running.';
  if (e.status === 403) return 'Your role cannot do this. Ask an administrator.';
  const byCode: Record<string, string> = {
    NOT_ELIGIBLE_FOR_TRUSTED:
      'This worker does not meet the Buildom Trusted bar set under Rules, or has open complaints.',
    INVALID_TRANSITION: 'This booking has moved on since the page loaded. Reload to see its current status.',
    BOOKING_CHANGED: 'This booking has moved on since the page loaded. Reload to see its current status.',
    CANNOT_CHANGE_OWN_STATUS: 'You cannot do that to your own account.',
    AMOUNT_CHANGED: 'The amount has changed since the page loaded. Reload and check it again.',
    REFERRAL_CHANGED: 'This invitation was already settled. Reload the page.',
    PHONE_TAKEN: 'That mobile number already has an account.',
    VALIDATION_FAILED: 'Some fields are missing or invalid.',
  };
  if (byCode[e.code]) return byCode[e.code];
  if (e.fields) return Object.values(e.fields).map((k) => translate('en', k)).join(' ');
  const msg = translate('en', e.message);
  return msg === e.message && e.message.includes('.') ? `Request failed (${e.code}).` : msg;
}
