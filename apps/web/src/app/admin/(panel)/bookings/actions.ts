'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

const ALLOWED = ['CANCEL', 'RESOLVE_COMPLETED', 'RESOLVE_CANCELLED'];

export async function bookingAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = String(form.get('bookingId'));
  const action = String(form.get('action'));
  const reason = String(form.get('reason') ?? '').trim();
  if (!ALLOWED.includes(action)) return { error: 'Unknown action.' };
  if (reason.length < 3) return { error: 'Write down the reason. Both parties can see the outcome, and it is kept in the audit log.' };
  try {
    await api('POST', `/admin/bookings/${id}/actions/${action}`, { body: { reason } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath(`/admin/bookings/${id}`);
  revalidatePath('/admin', 'layout');
  const done: Record<string, string> = {
    CANCEL: 'Booking cancelled. Both parties were notified.',
    RESOLVE_COMPLETED: 'Dispute resolved as completed. Both parties were notified.',
    RESOLVE_CANCELLED: 'Dispute resolved as cancelled. Both parties were notified.',
  };
  return { ok: done[action] };
}
