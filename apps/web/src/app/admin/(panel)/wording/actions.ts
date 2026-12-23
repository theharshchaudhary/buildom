'use server';

import { ApiError, api, describeError } from '@/lib/api';
import { revalidatePath } from 'next/cache';

export interface TextChange {
  key: string;
  en: string;
  ne: string;
}
/** An empty box puts the original back. `fields` says which text has a problem, as "key.locale". */
export async function saveTexts(changes: TextChange[]): Promise<{ error?: string; fields?: Record<string, string> }> {
  try {
    await api('PUT', '/admin/texts', { body: { changes: changes.map((c) => ({ key: c.key, en: c.en.trim() || null, ne: c.ne.trim() || null })) } });
  } catch (e) {
    const message = describeError(e);
    return { error: message, fields: e instanceof ApiError ? e.fields : undefined };
  }
  revalidatePath('/admin/wording');
  return {};
}
