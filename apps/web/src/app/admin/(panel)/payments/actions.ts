'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function collectCommission(_: ActionResult, form: FormData): Promise<ActionResult> {
  const reference = String(form.get('reference') ?? '').trim();
  const who = `${form.get('kind') === 'shop' ? 'shops/' : ''}${String(form.get('id'))}`;
  try {
    await api('POST', `/admin/commission/${who}/collect`, { body: { amount: Number(form.get('amount')), reference: reference || undefined } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/payments');
  return { ok: 'Marked as paid.' };
}
