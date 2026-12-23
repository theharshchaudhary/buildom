'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';
import { ACCESS_COOKIE, ACCESS_MAX_AGE, REFRESH_COOKIE, REFRESH_MAX_AGE, cookieOptions, type TokenPair } from '@/lib/session';

export async function changePassword(_: ActionResult, form: FormData): Promise<ActionResult> {
  const newPassword = String(form.get('newPassword') ?? '');
  if (newPassword !== form.get('repeat')) return { error: 'The two new passwords do not match.' };
  let tokens: TokenPair;
  try {
    tokens = await api<TokenPair>('POST', '/me/password', { body: { currentPassword: String(form.get('currentPassword') ?? ''), newPassword } });
  } catch (e) {
    return { error: describeError(e) };
  }
  // Every session was revoked, including this one, so carry on with the new tokens.
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(ACCESS_MAX_AGE));
  jar.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(REFRESH_MAX_AGE));
  return { ok: 'Password changed.' };
}

export async function saveProfile(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    await api('PATCH', '/me', { body: { fullName: String(form.get('fullName') ?? ''), email: String(form.get('email') ?? '').trim() || null } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  return { ok: 'Details saved.' };
}

export async function uploadPhoto(form: FormData): Promise<ActionResult> {
  try {
    await api('POST', '/me/avatar', { form });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  return { ok: 'Photo updated.' };
}
