'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function setAccountStatus(_: ActionResult, form: FormData): Promise<ActionResult> {
  const userId = String(form.get('userId'));
  const status = String(form.get('status'));
  const reason = String(form.get('reason') ?? '').trim();
  if (reason.length < 3) return { error: 'Give a reason. It is kept in the audit log.' };
  try {
    await api('POST', `/admin/users/${userId}/status`, { body: { status, reason } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath(`/admin/users/${userId}`);
  const done = { ACTIVE: 'Account reactivated.', SUSPENDED: 'Account suspended and signed out everywhere.', RESTRICTED: 'Account restricted.' };
  return { ok: done[status as keyof typeof done] ?? 'Saved.' };
}

export async function givePassword(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    const r = await api<{ temporaryPassword: string }>('POST', `/admin/users/${String(form.get('userId'))}/temporary-password`);
    return { ok: `New temporary password: ${r.temporaryPassword}. Tell the person now, it will not be shown again.` };
  } catch (e) {
    return { error: describeError(e) };
  }
}
