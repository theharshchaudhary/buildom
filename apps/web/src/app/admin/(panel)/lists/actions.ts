'use server';

import type { ListItem, ListKind, StageName } from '@buildom/shared';
import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, on, reorder, text } from '@/lib/form';

const path = (list: ListKind, id = '') => `/admin/lists/${list}${id && `/${id}`}`;
/** One stage a line, the English and Nepali boxes line by line. */
function stages(form: FormData): StageName[] | string {
  const lines = (k: string) => text(form, k).split('\n').map((l) => l.trim()).filter(Boolean);
  const [en, ne] = [lines('stagesEn'), lines('stagesNe')];
  if (en.length !== ne.length) return `There are ${en.length} stages in English and ${ne.length} in Nepali. Write the same number, one on each line.`;
  return en.map((e, i) => ({ en: e, ne: ne[i] }));
}

export async function addItem(list: ListKind, _: ActionResult, form: FormData): Promise<ActionResult> {
  const names = both(form, 'name');
  const s = stages(form);
  if (typeof s === 'string') return { error: s };
  return change(`${names.nameEn} added.`, () => api('POST', path(list), { body: { ...names, icon: text(form, 'icon'), active: true, sortOrder: 10_000, stages: s } }));
}

export async function editItem(list: ListKind, sortOrder: number, _: ActionResult, form: FormData): Promise<ActionResult> {
  const s = stages(form);
  if (typeof s === 'string') return { error: s };
  return change('Saved.', () => api('PATCH', path(list, text(form, 'id')), { body: { ...both(form, 'name'), icon: text(form, 'icon'), active: on(form, 'active'), sortOrder, stages: s } }));
}

export async function moveItem(list: ListKind, _: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, async () => {
    const rows = await api<ListItem[]>('GET', path(list));
    await reorder(rows, text(form, 'id'), text(form, 'move') === 'up', ({ id, nameEn, nameNe, icon, active, stages: st }, sortOrder) =>
      api('PATCH', path(list, id), { body: { nameEn, nameNe, icon, active, stages: st, sortOrder } }));
  });
}

export async function removeItem(list: ListKind, _: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', path(list, text(form, 'id'))));
}
