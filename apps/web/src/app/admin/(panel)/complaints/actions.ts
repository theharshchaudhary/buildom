'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

export async function updateComplaint(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('complaintId'));
  const status = String(form.get('status'));
  const resolution = String(form.get('resolution') ?? '').trim() || undefined;
  if ((status === 'RESOLVED' || status === 'CLOSED') && !resolution) {
    return { error: 'Write the resolution before resolving or closing. The person who reported it can see it.' };
  }
  try {
    await api('PATCH', `/admin/complaints/${id}`, { body: { status, resolution } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  return { ok: 'Saved. The person who reported it was notified.' };
}
