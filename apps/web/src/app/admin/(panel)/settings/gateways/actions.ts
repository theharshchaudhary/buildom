'use server';

import { GATEWAY_DEFS, type Gateway, type GatewayDefinition } from '@buildom/shared';
import type { ActionResult } from '@/components/ActionForm';
import { api } from '@/lib/api';
import { change, on, text } from '@/lib/form';

export async function saveGateway(gateway: Gateway, _: ActionResult, form: FormData): Promise<ActionResult> {
  const def: GatewayDefinition = GATEWAY_DEFS[gateway];
  const enabled = on(form, 'enabled');
  const values = Object.fromEntries(Object.keys(def.fields).map((k) => [k, text(form, k)]));
  return change(enabled ? `Saved. People can pay with ${def.label} in the app${values.mode === 'live' ? '' : ', with test money only'}.` : `Saved. ${def.label} is off.`, () => api('PUT', `/admin/gateways/${gateway}`, { body: { enabled, values } }));
}
