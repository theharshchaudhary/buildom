'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { both, change, text } from '@/lib/form';

const PLAIN = ['primary', 'accent', 'phone', 'whatsapp', 'email', 'address', 'facebook', 'appName', 'appNameNe'] as const;
export async function saveBrand(_: ActionResult, form: FormData): Promise<ActionResult> {
  const body = { ...both(form, 'tagline', 'hours'), ...Object.fromEntries(PLAIN.map((k) => [k, text(form, k)])) };
  return change('Saved. The apps show it the next time they are opened.', () => api('PUT', '/admin/brand', { body }));
}
export async function setLogo(form: FormData): Promise<ActionResult> {
  return change('Logo saved.', () => api('POST', '/admin/brand/logo', { form }));
}
export async function removeLogo(): Promise<ActionResult> {
  return change(null, () => api('DELETE', '/admin/brand/logo'));
}
