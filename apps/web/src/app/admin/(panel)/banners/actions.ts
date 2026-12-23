'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, on, reorder, text, when } from '@/lib/form';
import type { BannerRow } from './BannerForm';

const URL = '/admin/banners';
export async function saveBanner(sortOrder: number, _: ActionResult, form: FormData): Promise<ActionResult> {
  const id = text(form, 'id');
  const goes = text(form, 'goes');
  const body = {
    ...both(form, 'title', 'text'),
    link: goes === 'web' ? text(form, 'web') : goes,
    audience: text(form, 'audience'),
    startsAt: when(form, 'startsAt'),
    endsAt: when(form, 'endsAt'),
    active: on(form, 'active'),
    sortOrder,
  };
  return id ? change('Saved.', () => api('PATCH', `${URL}/${id}`, { body })) : change('Added. Open it above to give it a picture.', () => api('POST', URL, { body }));
}
export async function moveBanner(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, async () => {
    const rows = await api<BannerRow[]>('GET', URL);
    await reorder(rows, text(form, 'id'), text(form, 'move') === 'up', ({ id, imageUrl: _i, ...b }, sortOrder) => api('PATCH', `${URL}/${id}`, { body: { ...b, sortOrder } }));
  });
}
export async function removeBanner(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', `${URL}/${text(form, 'id')}`));
}
export async function setBannerImage(id: string, form: FormData): Promise<ActionResult> {
  return change('Picture saved.', () => api('POST', `${URL}/${id}/image`, { form }));
}
export async function removeBannerImage(_: ActionResult, form: FormData): Promise<ActionResult> {
  return change(null, () => api('DELETE', `${URL}/${text(form, 'id')}/image`));
}
