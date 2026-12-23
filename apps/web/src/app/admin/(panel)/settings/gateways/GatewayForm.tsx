'use client';

import { GATEWAY_DEFS, type Gateway, type GatewayDefinition } from '@buildom/shared';
import { useState } from 'react';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Choice, Tick } from '@/components/forms';
import { Banner, Field, Pill, Sheet, btn, input } from '@/components/ui';
import { saveGateway } from './actions';

export interface GatewayView {
  enabled: boolean;
  ready: boolean;
  fields: Record<string, { value?: string; saved: boolean }>;
}

export function GatewayForm({ gateway, view }: { gateway: Gateway; view: GatewayView }) {
  const def: GatewayDefinition = GATEWAY_DEFS[gateway];
  const [mode, setMode] = useState(view.fields.mode?.value ?? 'test');
  const live = view.fields.mode?.value === 'live';
  return (
    <Sheet
      title={def.label}
      aside={<Pill tone={view.enabled ? (!view.ready ? 'bad' : live ? 'ok' : 'warn') : 'neutral'}>{view.enabled ? (!view.ready ? 'Not working' : live ? 'On, real money' : 'On, test money') : 'Off'}</Pill>}
    >
      <ActionForm action={saveGateway.bind(null, gateway)} className="space-y-4 p-5">
        <p className="text-[15px] text-ink-muted">{def.about}</p>
        {view.enabled && !view.ready ? <Banner tone="bad">This is on but cannot take payments. Enter the missing details again.</Banner> : null}
        {Object.entries(def.fields).map(([k, f]) => {
          const saved = view.fields[k];
          return (
            <Field key={k} label={f.label} hint={f.hint}>
              {f.options ? (
                <span className="block" onChange={(e) => k === 'mode' && setMode((e.target as HTMLSelectElement).value)}>
                  <Choice name={k} options={f.options} value={saved?.value ?? f.default} />
                </span>
              ) : (
                <input
                  // A saved key is never shown again; empty means "keep it".
                  key={String(saved?.saved)}
                  name={k}
                  type={f.secret ? 'password' : 'text'}
                  defaultValue={f.secret ? '' : saved?.value}
                  placeholder={f.secret && saved?.saved ? 'Saved. Leave empty to keep it.' : undefined}
                  autoComplete={f.secret ? 'new-password' : 'off'}
                  spellCheck={false}
                  className={input}
                />
              )}
            </Field>
          );
        })}
        {mode === 'live' ? <Banner tone="info">Live mode takes real money from customers. Make one small payment yourself after saving.</Banner> : null}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
          <Tick name="enabled" label={`Let people pay with ${def.label} in the app`} checked={view.enabled} />
          <Submit className={btn.primary}>Save</Submit>
        </div>
      </ActionForm>
    </Sheet>
  );
}
