'use client';

import { CHANNEL_DEFS, type Channel, type ChannelDefinition } from '@buildom/shared';
import { useActionState, useState } from 'react';
import { ActionForm, Submit, type ActionResult } from '@/components/ActionForm';
import { Banner, Pill, Sheet, btn, input, textarea } from '@/components/ui';
import { saveChannel, testChannel } from './actions';

export interface ChannelView {
  enabled: boolean;
  ready: boolean;
  fields: Record<string, { value?: string; saved: boolean }>;
}

/** One channel: its credentials, the switch and a test. */
export function ChannelForm({ channel, view }: { channel: Channel; view: ChannelView }) {
  const def: ChannelDefinition = CHANNEL_DEFS[channel];
  // Kept in state, because a form empties itself after an action and an error must not lose a pasted file.
  const [values, setValues] = useState(() => Object.fromEntries(Object.keys(def.fields).map((k) => [k, view.fields[k]?.value ?? ''])));
  const [enabled, setEnabled] = useState(view.enabled);
  const [state, save] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const result = await saveChannel(channel, prev, form);
    // A saved secret is not shown again; empty now means "keep it".
    if (result?.ok) setValues((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, def.fields[k].secret ? '' : x])));
    return result;
  }, null);
  const set = (k: string, v: string) => setValues((old) => ({ ...old, [k]: v }));

  return (
    <Sheet
      title={`${def.label} with ${def.provider}`}
      aside={<Pill tone={view.enabled ? (view.ready ? 'ok' : 'bad') : 'neutral'}>{view.enabled ? (view.ready ? 'On' : 'Not working') : 'Off'}</Pill>}
    >
      <div className="grid lg:grid-cols-[3fr_2fr]">
        <form action={save} className="space-y-4 p-5">
          <p className="text-[15px] text-ink-muted">{def.about}</p>
          {state?.error ? <Banner tone="bad">{state.error}</Banner> : null}
          {state?.ok ? <Banner tone="ok">{state.ok}</Banner> : null}
          {view.enabled && !view.ready ? <Banner tone="bad">This is on but cannot send. Enter the missing details again.</Banner> : null}
          {Object.entries(def.fields).map(([k, f]) => {
            const id = `${channel}-${k}`;
            const saved = f.secret && view.fields[k]?.saved;
            const common = {
              id,
              name: k,
              value: values[k],
              onChange: (e: { target: { value: string } }) => set(k, e.target.value),
              placeholder: saved ? 'Saved. Leave empty to keep it.' : undefined,
              autoComplete: 'off',
              spellCheck: false,
              'aria-describedby': f.hint ? `${id}-hint` : undefined,
            };
            return (
              <div key={k} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={id} className="text-[14px] font-semibold">
                    {f.label}
                    {f.required ? '' : <span className="font-normal text-ink-muted"> (optional)</span>}
                  </label>
                  {f.type === 'json' ? (
                    <label className="cursor-pointer text-[14px] font-semibold text-navy-700 hover:underline focus-within:underline">
                      Choose the file
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file && file.size < 20_000) set(k, await file.text());
                        }}
                      />
                    </label>
                  ) : null}
                </div>
                {f.type === 'json' ? (
                  <textarea {...common} rows={3} className={`${textarea} font-mono text-[13px]`} />
                ) : (
                  <input {...common} type={f.secret ? 'password' : f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : 'text'} min={0} className={input} {...(f.secret ? { autoComplete: 'new-password' } : {})} />
                )}
                {f.hint ? (
                  <p id={`${id}-hint`} className="text-[13px] text-ink-muted">
                    {f.hint}
                  </p>
                ) : null}
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-4">
            <label className="flex h-10 items-center gap-2 font-semibold">
              <input type="checkbox" name="enabled" value="true" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-5 accent-navy-700" />
              Turn on {channel === 'sms' ? 'SMS' : channel === 'email' ? 'email' : 'push notifications'}
            </label>
            <Submit className={btn.primary}>Save</Submit>
          </div>
        </form>
        <div className="border-t border-rule bg-concrete/40 p-5 lg:border-t-0 lg:border-l lg:rounded-br-xl">
          <h3 className="mb-1 text-[15px] font-semibold">Send a test</h3>
          <p className="mb-3 text-[14px] text-ink-muted">Uses the saved details, so save first. It works while this is off.</p>
          <ActionForm action={testChannel.bind(null, channel)} className="space-y-2">
            <input name="to" required aria-label={def.testLabel} placeholder={def.testLabel} type={channel === 'email' ? 'email' : 'tel'} className={input} />
            <Submit className={btn.secondary} pendingLabel="Sending…">
              Send test
            </Submit>
          </ActionForm>
        </div>
      </div>
    </Sheet>
  );
}
