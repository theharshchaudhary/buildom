'use server';

import type { FaqInput } from '@buildom/shared';
import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, on, reorder, text } from '@/lib/form';

const URL = '/admin/faqs';
export async function saveFaq(sortOrder: number, _: ActionResult, form: FormData): Promise<ActionResult> {
  const id = text(form, 'id');
  const body = { ...both(form, 'question', 'answer'), audience: text(form, 'audience'), active: on(form, 'active'), sortOrder };
  return id ? change('Saved.', () => api('PATCH', `${URL}/${id}`, { body })) : change('Question added.', () => api('POST', URL, { body }));
}
export async function moveFaq(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, async () => {
    const rows = await api<(FaqInput & { id: string })[]>('GET', URL);
    await reorder(rows, text(form, 'id'), text(form, 'move') === 'up', ({ id, ...f }, sortOrder) => api('PATCH', `${URL}/${id}`, { body: { ...f, sortOrder } }));
  });
}
export async function removeFaq(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', `${URL}/${text(form, 'id')}`));
}
