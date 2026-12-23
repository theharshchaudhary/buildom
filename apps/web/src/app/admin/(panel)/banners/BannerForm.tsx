'use client';

import { BANNER_LINKS, type BannerCard } from '@buildom/shared';
import { useState } from 'react';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Both, Choice, Tick } from '@/components/forms';
import { Field, btn, input } from '@/components/ui';
import { AUDIENCE_OPTIONS } from '@/lib/audience';
import { localTime } from '@/lib/format';
import { saveBanner } from './actions';

export interface BannerRow extends BannerCard {
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  sortOrder: number;
}

export function BannerForm({ banner: b, pages }: { banner?: BannerRow; pages: { slug: string; titleEn: string }[] }) {
  const screens = [...BANNER_LINKS, ...pages.map((p) => ({ value: `/page/${p.slug}`, label: `Page: ${p.titleEn}` }))];
  const known = !b || screens.some((s) => s.value === b.link);
  const [goes, setGoes] = useState(known ? (b?.link ?? '') : 'web');
  return (
    <ActionForm action={saveBanner.bind(null, b?.sortOrder ?? 10_000)} clear={!b} className="space-y-4">
      <input type="hidden" name="id" value={b?.id ?? ''} />
      <Both name="title" label="Title" en={b?.titleEn} ne={b?.titleNe} max={80} />
      <Both name="text" label="Text" en={b?.textEn} ne={b?.textNe} max={200} rows={2} optional />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tapping it opens">
          <select name="goes" value={goes} onChange={(e) => setGoes(e.target.value)} className={input}>
            {screens.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
            <option value="web">A web address</option>
          </select>
        </Field>
        <Field label="Who sees it">
          <Choice name="audience" options={AUDIENCE_OPTIONS} value={b?.audience} />
        </Field>
      </div>
      {goes === 'web' ? (
        <Field label="Web address">
          <input name="web" type="url" required pattern="https://.*" placeholder="https://" defaultValue={known ? '' : b?.link} className={input} />
        </Field>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" hint="Nepal time. Empty means now.">
          <input name="startsAt" type="datetime-local" defaultValue={localTime(b?.startsAt)} className={input} />
        </Field>
        <Field label="Ends" hint="Empty means until you switch it off.">
          <input name="endsAt" type="datetime-local" defaultValue={localTime(b?.endsAt)} className={input} />
        </Field>
      </div>
      <Tick name="active" label="On" checked={b?.active ?? true} />
      <Submit className={btn.primary}>{b ? 'Save banner' : 'Add banner'}</Submit>
    </ActionForm>
  );
}
