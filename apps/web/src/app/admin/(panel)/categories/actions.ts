'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function toggleCategory(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('id'));
  const active = form.get('active') === 'true';
  try {
    await api('PATCH', `/admin/categories/${id}`, { body: { active } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/categories');
  return null;
}

export async function createCategory(_: ActionResult, form: FormData): Promise<ActionResult> {
  const nameEn = String(form.get('nameEn') ?? '').trim();
  const nameNe = String(form.get('nameNe') ?? '').trim();
  const icon = String(form.get('icon') ?? '').trim() || 'construct-outline';
  const slug = nameEn.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!nameEn || !nameNe) return { error: 'Enter the service name in both English and Nepali.' };
  try {
    await api('POST', '/admin/categories', { body: { slug, nameEn, nameNe, icon, active: false, sortOrder: 100 } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/categories');
  return { ok: `${nameEn} added. It stays hidden from the apps until you show it.` };
}

export async function editCategory(_: ActionResult, form: FormData): Promise<ActionResult> {
  const text = (k: string) => String(form.get(k) ?? '').trim();
  const sortOrder = Number(form.get('sortOrder'));
  if (!Number.isInteger(sortOrder)) return { error: 'Position must be a whole number.' };
  try {
    await api('PATCH', `/admin/categories/${text('id')}`, { body: { nameEn: text('nameEn'), nameNe: text('nameNe'), icon: text('icon'), sortOrder } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin/categories');
  return { ok: 'Service saved.' };
}
