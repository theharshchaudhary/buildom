'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function addStaff(_: ActionResult, form: FormData): Promise<ActionResult> {
  const fullName = String(form.get('fullName') ?? '').trim();
  try {
    const r = await api<{ temporaryPassword: string }>('POST', '/admin/staff', { body: { fullName, phone: form.get('phone'), access: form.get('access') } });
    revalidatePath('/admin/staff');
    return { ok: `${fullName} can log in now. Temporary password: ${r.temporaryPassword}. Write it down, it will not be shown again.` };
  } catch (e) {
    return { error: describeError(e) };
  }
}

export async function manageStaff(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('id'));
  const what = String(form.get('do'));
  try {
    if (what === 'PASSWORD') {
      const r = await api<{ temporaryPassword: string }>('POST', `/admin/users/${id}/temporary-password`);
      return { ok: `New temporary password: ${r.temporaryPassword}. Write it down, it will not be shown again.` };
    }
    if (what === 'ACCESS') await api('PATCH', `/admin/staff/${id}`, { body: { access: form.get('access') } });
    else if (what === 'SUSPENDED' || what === 'ACTIVE') {
      await api('POST', `/admin/users/${id}/status`, { body: { status: what, reason: what === 'ACTIVE' ? 'Staff access restored' : 'Staff access removed' } });
    } else return { error: 'Unknown action.' };
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/staff');
  return { ok: 'Saved.' };
}
