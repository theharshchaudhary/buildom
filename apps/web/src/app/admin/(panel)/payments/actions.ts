'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';
import { change, text } from '@/lib/form';

export async function settle(_: ActionResult, form: FormData): Promise<ActionResult> {
  const who = `${text(form, 'kind') === 'shop' ? 'shops/' : ''}${text(form, 'id')}`;
  return change('Recorded.', () => api('POST', `/admin/commission/${who}/collect`, { body: { amount: Number(form.get('amount')), reference: text(form, 'reference') || undefined } }));
}

export async function settleOnline(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = text(form, 'id');
  const what = text(form, 'do');
  if (what === 'check') {
    try {
      const { status } = await api<{ status: string }>('POST', `/admin/online-payments/${id}/check`);
      if (status === 'STARTED') return { ok: 'The provider says it is still not paid.' };
      return change(status === 'PAID' ? 'The provider confirms it was paid.' : 'The provider says it did not go through.', async () => {});
    } catch (e) {
      return { error: describeError(e) };
    }
  }
  if (what !== 'refunded' && what !== 'released') return { error: 'Unknown action.' };
  return change(what === 'refunded' ? 'Refund recorded.' : 'Recorded as paid to them.', () => api('POST', `/admin/online-payments/${id}/${what}`, { body: { reference: text(form, 'reference') || undefined } }));
}
