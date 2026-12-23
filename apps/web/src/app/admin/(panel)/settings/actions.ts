'use server';

import { SETTINGS, SETTING_KEYS } from '@buildom/shared';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function saveSettings(_: ActionResult, form: FormData): Promise<ActionResult> {
  const body: Record<string, number | boolean> = {};
  for (const key of SETTING_KEYS) {
    const raw = form.get(key);
    if (raw === null || raw === '') continue;
    body[key] = SETTINGS[key].type === 'boolean' ? raw === 'true' : Number(raw);
  }
  try {
    await api('PATCH', '/admin/settings', { body });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  return { ok: 'Rules saved.' };
}
