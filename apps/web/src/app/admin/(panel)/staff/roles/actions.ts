'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { change, text } from '@/lib/form';

const body = (form: FormData) => ({ name: text(form, 'name'), permissions: form.getAll('can').map(String) });

export async function addRole(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(`${text(form, 'name')} added. Give it to someone under Staff.`, () => api('POST', '/admin/roles', { body: body(form) }));
}
export async function saveRole(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change('Saved. It applies to everyone with this role from their next click.', () => api('PUT', `/admin/roles/${text(form, 'id')}`, { body: body(form) }));
}
export async function removeRole(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', `/admin/roles/${text(form, 'id')}`));
}
