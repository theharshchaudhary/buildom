'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

/** Approve at a level, ask for more information, or reject. */
export async function decide(_: ActionResult, form: FormData): Promise<ActionResult> {
  const workerId = String(form.get('workerId'));
  const userId = String(form.get('userId'));
  const who = String(form.get('who') ?? 'Worker');
  const choice = String(form.get('choice') ?? '');
  const note = String(form.get('note') ?? '').trim() || undefined;

  const [decision, level] =
    choice === 'L2' ? ['APPROVE', 2] : choice === 'L3' ? ['APPROVE', 3] : choice === 'L4' ? ['APPROVE', 4] : [choice, undefined];
  if (!['APPROVE', 'REJECT', 'NEEDS_INFO'].includes(decision as string)) return { error: 'Choose a decision.' };
  if (decision !== 'APPROVE' && !note) {
    return { error: 'Add a note. The worker sees it and needs to know what to fix.' };
  }

  try {
    await api('POST', `/admin/workers/${workerId}/verification`, { body: { decision, level, note } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath('/admin', 'layout');
  revalidatePath(`/admin/verifications/${userId}`);
  redirect(`/admin/verifications?done=${String(decision).toLowerCase()}&who=${encodeURIComponent(who)}`);
}

/** Accept or reject one document, with an optional note to the worker. */
export async function reviewDocument(_: ActionResult, form: FormData): Promise<ActionResult> {
  const docId = String(form.get('docId'));
  const userId = String(form.get('userId'));
  const status = String(form.get('status'));
  const note = String(form.get('note') ?? '').trim() || undefined;
  if (status === 'REJECTED' && !note) return { error: 'Say why the document is rejected, for example "photo is blurred".' };
  try {
    await api('POST', `/admin/documents/${docId}/review`, { body: { status, note } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath(`/admin/verifications/${userId}`);
  return { ok: status === 'ACCEPTED' ? 'Document accepted.' : 'Document rejected.' };
}
