'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function decideShop(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('shopId'));
  const decision = String(form.get('decision'));
  const note = String(form.get('note') ?? '').trim();
  if (decision === 'REJECT' && !note) return { error: 'Write what the supplier needs to fix.' };
  try {
    await api('POST', `/admin/shops/${id}/decision`, { body: { decision, note: note || undefined } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  return { ok: decision === 'APPROVE' ? 'Shop approved. Customers can order now.' : 'Shop rejected. The supplier has been told why.' };
}

export async function setProductHidden(_: ActionResult, form: FormData): Promise<ActionResult> {
  try {
    await api('POST', `/admin/products/${String(form.get('productId'))}/hidden`, { body: { hidden: form.get('hidden') === 'true' } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/shops', 'layout');
  return null;
}
