'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function settleReferral(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('id'));
  const pay = form.get('do') === 'pay';
  const note = String(form.get('note') ?? '').trim();
  if (!pay && note.length < 3) return { error: 'Write why it does not count. It is kept in the audit log.' };
  try {
    await api('POST', `/admin/referrals/${id}/${pay ? 'pay' : 'reject'}`, { body: pay ? { reference: note || undefined } : { reason: note } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  return { ok: pay ? 'Marked as paid.' : 'Turned down.' };
}
