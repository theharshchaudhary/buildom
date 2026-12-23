'use client';

import { useState } from 'react';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Both, Choice, Tick } from '@/components/forms';
import { Field, btn, input } from '@/components/ui';
import { localTime } from '@/lib/format';
import { savePromo } from './actions';

export interface Promo {
  id: string;
  code: string;
  nameEn: string;
  nameNe: string;
  kind: 'PERCENT' | 'FIXED';
  value: number;
  maxDiscount: number | null;
  minSpend: number;
  appliesTo: 'ALL' | 'BOOKINGS' | 'ORDERS';
  automatic: boolean;
  firstOnly: boolean;
  startsAt: string | null;
  endsAt: string | null;
  totalLimit: number | null;
  perPerson: number | null;
  active: boolean;
  uses: number;
  given: number;
}

export function PromoForm({ promo: p }: { promo?: Promo }) {
  const [kind, setKind] = useState<string>(p?.kind ?? 'PERCENT');
  return (
    <ActionForm action={savePromo} clear={!p} className="space-y-4">
      <input type="hidden" name="id" value={p?.id ?? ''} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" hint="3 to 20 letters and numbers.">
          <input name="code" defaultValue={p?.code} required pattern="[A-Za-z0-9]{3,20}" maxLength={20} placeholder="DASHAIN" autoComplete="off" className={`${input} uppercase placeholder:normal-case`} />
        </Field>
        <Field label="For">
          <Choice
            name="appliesTo"
            value={p?.appliesTo}
            options={[
              { value: 'ALL', label: 'Bookings and material orders' },
              { value: 'BOOKINGS', label: 'Bookings only' },
              { value: 'ORDERS', label: 'Material orders only' },
            ]}
          />
        </Field>
      </div>
      <Both name="name" label="Name" en={p?.nameEn} ne={p?.nameNe} max={80} placeholders={['Dashain offer', 'दशैं अफर']} hint="People see this next to their discount." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Discount">
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={input}>
            <option value="PERCENT">Percent off</option>
            <option value="FIXED">Rupees off</option>
          </select>
        </Field>
        <Field label={kind === 'PERCENT' ? 'Percent' : 'Rupees'}>
          <input name="value" type="number" required min={1} max={kind === 'PERCENT' ? 100 : 1_000_000} defaultValue={p?.value} className={input} />
        </Field>
        {kind === 'PERCENT' ? (
          <Field label="At most, in rupees" hint="Empty means no limit.">
            <input name="maxDiscount" type="number" min={1} defaultValue={p?.maxDiscount ?? ''} className={input} />
          </Field>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Lowest price, in rupees">
          <input name="minSpend" type="number" min={0} defaultValue={p?.minSpend ?? 0} className={input} />
        </Field>
        <Field label="Times each person" hint="Empty means no limit.">
          <input name="perPerson" type="number" min={1} max={1000} defaultValue={p ? (p.perPerson ?? '') : 1} className={input} />
        </Field>
        <Field label="Times in total" hint="Empty means no limit.">
          <input name="totalLimit" type="number" min={1} defaultValue={p?.totalLimit ?? ''} className={input} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" hint="Nepal time. Empty means now.">
          <input name="startsAt" type="datetime-local" defaultValue={localTime(p?.startsAt)} className={input} />
        </Field>
        <Field label="Ends" hint="Empty means until you switch it off.">
          <input name="endsAt" type="datetime-local" defaultValue={localTime(p?.endsAt)} className={input} />
        </Field>
      </div>
      <Tick name="automatic" label="Give it to everyone without a code" hint="For festivals: the discount appears by itself." checked={p?.automatic} />
      <Tick name="firstOnly" label="Only for a first booking or order" checked={p?.firstOnly} />
      <Tick name="active" label="On" checked={p?.active ?? true} />
      <Submit className={btn.primary}>{p ? 'Save discount' : 'Add discount'}</Submit>
    </ActionForm>
  );
}
