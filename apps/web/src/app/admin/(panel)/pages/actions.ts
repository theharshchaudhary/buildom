'use server';

import { redirect } from 'next/navigation';
import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, text } from '@/lib/form';

export async function addPage(_: ActionResult, form: FormData): Promise<ActionResult> {
  const titles = both(form, 'title');
  const slug = titles.titleEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (slug.length < 2) return { error: 'The English title needs letters or numbers.' };
  const failed = await change(null, () => api('POST', '/admin/pages', { body: { slug, ...titles } }));
  if (failed) return failed;
  redirect(`/admin/pages/${slug}`);
}
export async function savePage(_: ActionResult, form: FormData): Promise<ActionResult> {
  const slug = text(form, 'slug');
  const published = text(form, 'do') === 'publish' || (text(form, 'do') === 'save' && text(form, 'published') === 'true');
  return change(published ? 'Saved. Everyone can read it now.' : 'Saved as a draft. Only staff can see it.', () => api('PUT', `/admin/pages/${slug}`, { body: { ...both(form, 'title', 'body'), published } }));
}
export async function removePage(_: ActionResult, form: FormData): Promise<ActionResult> {
  const failed = await change(null, () => api('DELETE', `/admin/pages/${text(form, 'id')}`));
  if (failed) return failed;
  redirect('/admin/pages');
}
