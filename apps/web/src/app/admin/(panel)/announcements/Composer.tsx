'use client';

import { useEffect, useState } from 'react';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Both, Tick } from '@/components/forms';
import { Field, btn, input } from '@/components/ui';
import { AUDIENCE_OPTIONS } from '@/lib/audience';
import { countPeople, sendAnnouncement } from './actions';

export type Channels = { push: boolean; sms: boolean; email: boolean };

export function Composer({ channels, appName }: { channels: Channels; appName: string }) {
  const [audience, setAudience] = useState('ALL');
  const [city, setCity] = useState('');
  const [reach, setReach] = useState<{ people: number; withEmail: number } | null>(null);
  const [text, setText] = useState({ title: '', body: '' });

  useEffect(() => {
    let current = true;
    const t = setTimeout(async () => {
      const r = await countPeople(audience, city.trim());
      if (current) setReach(r);
    }, 300);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [audience, city]);

  const off = 'Off. Turn it on under Settings, Notifications.';
  const people = reach ? `${reach.people.toLocaleString('en-IN')} ${reach.people === 1 ? 'person' : 'people'}` : null;
  return (
    <div className="grid lg:grid-cols-[3fr_2fr]">
      <ActionForm action={sendAnnouncement} className="space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Who gets it">
            <select name="audience" value={audience} onChange={(e) => setAudience(e.target.value)} className={input}>
              {AUDIENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="City (optional)" hint="Only people who saved an address there.">
            <input name="city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="e.g. Lalitpur" className={input} />
          </Field>
        </div>
        <div
          className="space-y-4"
          onInput={(e) => {
            const t = e.target as HTMLInputElement;
            if (t.name === 'titleEn') setText((v) => ({ ...v, title: t.value }));
            if (t.name === 'bodyEn') setText((v) => ({ ...v, body: t.value }));
          }}
        >
          <Both name="title" label="Title" max={80} />
          <Both name="body" label="Message" rows={4} max={500} hint="Each person gets it in the language they use the app in." />
        </div>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-[14px] font-semibold">Also send it by</legend>
          <p className="text-[14px] text-ink-muted">Everyone sees it in the app under Notifications.</p>
          <Tick name="push" label="Push notification" hint={channels.push ? undefined : off} disabled={!channels.push} checked={channels.push} />
          <Tick name="sms" label="SMS" hint={channels.sms ? 'Each SMS costs you money. At most 80% of your daily SMS limit is used, so sign-up codes keep working.' : off} disabled={!channels.sms} />
          <Tick name="email" label="Email" hint={channels.email ? `Reaches ${reach?.withEmail ?? 0} of them who confirmed an email address.` : off} disabled={!channels.email} />
        </fieldset>
        <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-4">
          <Submit className={btn.primary} pendingLabel="Sending…" disabled={reach?.people === 0} ask={`Send this to ${people ?? 'everyone chosen'}? It cannot be taken back.`}>
            Send now
          </Submit>
          <p aria-live="polite" className="text-[15px] text-ink-muted">
            {people ? (reach!.people ? `Goes to ${people}.` : 'Nobody matches this.') : ' '}
          </p>
        </div>
      </ActionForm>
      <div className="border-t border-rule bg-concrete/40 p-5 lg:border-t-0 lg:border-l lg:rounded-br-xl">
        <h3 className="mb-3 text-[15px] font-semibold">How it looks on a phone</h3>
        <div className="rounded-2xl border border-rule bg-white p-4 shadow-sm">
          <p className="text-[13px] text-ink-muted">{appName}, now</p>
          <p className="mt-1 font-semibold break-words">{text.title || 'Title'}</p>
          <p className="text-[15px] break-words whitespace-pre-line text-ink-muted">{text.body || 'Message'}</p>
        </div>
      </div>
    </div>
  );
}
