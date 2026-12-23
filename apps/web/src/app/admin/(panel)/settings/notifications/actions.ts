'use server';

import { CHANNEL_DEFS, UPDATE_GROUP_KEYS, CHANNELS, type Channel, type ChannelDefinition } from '@buildom/shared';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';

const PAGE = '/admin/settings/notifications';

export async function saveChannel(channel: Channel, _: ActionResult, form: FormData): Promise<ActionResult> {
  const def: ChannelDefinition = CHANNEL_DEFS[channel];
  const enabled = form.get('enabled') === 'true';
  const values = Object.fromEntries(Object.keys(def.fields).map((k) => [k, String(form.get(k) ?? '')]));
  try {
    await api('PUT', `/admin/channels/${channel}`, { body: { enabled, values } });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath(PAGE);
  return { ok: enabled ? `Saved. ${def.label} is on.` : `Saved. ${def.label} is off.` };
}

export async function testChannel(channel: Channel, _: ActionResult, form: FormData): Promise<ActionResult> {
  const to = String(form.get('to') ?? '').trim();
  try {
    await api('POST', `/admin/channels/${channel}/test`, { body: { to } });
  } catch (e) {
    return { error: describeError(e) };
  } finally {
    revalidatePath(PAGE);
  }
  return { ok: `Sent to ${to}. Check that it arrived.` };
}

export async function saveRoutes(_: ActionResult, form: FormData): Promise<ActionResult> {
  const body = Object.fromEntries(UPDATE_GROUP_KEYS.map((g) => [g, Object.fromEntries(CHANNELS.map((c) => [c, form.get(`${g}.${c}`) === 'on']))]));
  try {
    await api('PUT', '/admin/channels/routes', { body });
  } catch (e) {
    return { error: describeError(e) };
  }
  revalidatePath(PAGE);
  return { ok: 'Saved.' };
}
