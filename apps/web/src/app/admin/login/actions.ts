'use server';

import { loginSchema } from '@buildom/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/components/ActionForm';
import {
  ACCESS_COOKIE,
  ACCESS_MAX_AGE,
  API_URL,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  cookieOptions,
  type TokenPair,
} from '@/lib/session';

const STAFF = ['ADMIN', 'OPS'];

export async function login(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({ phone: form.get('phone'), password: form.get('password') });
  if (!parsed.success) return { error: 'Enter a 10-digit mobile number and your password.' };

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed.data),
      cache: 'no-store',
    });
  } catch {
    return { error: 'The Buildom API is not reachable. Check that it is running.' };
  }
  if (res.status === 401) return { error: 'That mobile number and password do not match.' };
  if (res.status === 403) return { error: 'This account is suspended.' };
  if (!res.ok) return { error: 'Login failed. Try again.' };

  const tokens = (await res.json()) as TokenPair;
  if (!STAFF.includes(tokens.user.role)) {
    // Not staff: drop the session we were just given.
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    }).catch(() => {});
    return { error: 'This dashboard is for Buildom staff. Customers and workers use the Buildom app.' };
  }

  const jar = await cookies();
  jar.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(ACCESS_MAX_AGE));
  jar.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(REFRESH_MAX_AGE));

  const next = String(form.get('next') ?? '');
  // Only same-site admin paths, never an open redirect.
  redirect(next.startsWith('/admin/') && !next.startsWith('//') ? next : '/admin');
}

export async function logout() {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
  }
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect('/admin/login');
}
