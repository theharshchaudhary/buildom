'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, on, reorder, text } from '@/lib/form';
import type { CategoryRow } from '@/lib/types';

export async function createCategory(_: ActionResult, form: FormData): Promise<ActionResult> {
  const names = both(form, 'name');
  const slug = names.nameEn.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) return { error: 'The English name needs letters or numbers.' };
  return change(`${names.nameEn} added. It stays hidden from the apps until you show it.`, () =>
    api('POST', '/admin/categories', { body: { slug, ...names, icon: text(form, 'icon'), active: false, sortOrder: 10_000 } }));
}

export async function editCategory(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change('Saved.', () => api('PATCH', `/admin/categories/${text(form, 'id')}`, { body: { ...both(form, 'name'), icon: text(form, 'icon'), active: on(form, 'active') } }));
}

export async function setCategoryImage(id: string, form: FormData): Promise<ActionResult> {
  return change('Photo saved.', () => api('POST', `/admin/categories/${id}/image`, { form }));
}
export async function removeCategoryImage(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', `/admin/categories/${text(form, 'id')}/image`));
}

export async function moveCategory(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, async () => {
    const rows = await api<CategoryRow[]>('GET', '/admin/categories');
    await reorder(rows, text(form, 'id'), text(form, 'move') === 'up', (r, sortOrder) => api('PATCH', `/admin/categories/${r.id}`, { body: { sortOrder } }));
  });
}
