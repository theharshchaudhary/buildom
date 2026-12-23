'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function setReviewHidden(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('id'));
  const list = form.get('of') === 'shop-reviews' ? 'shop-reviews' : 'reviews';
  const hide = form.get('do') === 'hide';
  const reason = String(form.get('reason') ?? '').trim();
  if (hide && reason.length < 3) return { error: 'Give a reason. It is kept in the audit log.' };
  try {
    await api('POST', `/admin/${list}/${id}/${hide ? 'hide' : 'show'}`, hide ? { body: { reason } } : {});
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/reviews');
  return { ok: hide ? 'Review hidden.' : 'Review shown again.' };
}
