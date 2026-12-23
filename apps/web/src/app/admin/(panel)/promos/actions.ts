'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, num, on, text, when } from '@/lib/form';

function body(form: FormData) {
  const kind = text(form, 'kind');
  return {
    code: text(form, 'code'),
    ...both(form, 'name'),
    kind,
    value: num(form, 'value'),
    maxDiscount: kind === 'PERCENT' ? num(form, 'maxDiscount') : null,
    minSpend: num(form, 'minSpend') ?? 0,
    appliesTo: text(form, 'appliesTo'),
    automatic: on(form, 'automatic'),
    firstOnly: on(form, 'firstOnly'),
    startsAt: when(form, 'startsAt'),
    endsAt: when(form, 'endsAt'),
    totalLimit: num(form, 'totalLimit'),
    perPerson: num(form, 'perPerson'),
    active: on(form, 'active'),
  };
}
export async function savePromo(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = text(form, 'id');
  return id
    ? change('Saved.', () => api('PATCH', `/admin/promos/${id}`, { body: body(form) }))
    : change(`${text(form, 'code').toUpperCase()} added.`, () => api('POST', '/admin/promos', { body: body(form) }));
}
export async function removePromo(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', `/admin/promos/${text(form, 'id')}`));
}
