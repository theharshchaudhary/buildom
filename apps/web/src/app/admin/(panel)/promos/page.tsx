import type { Metadata } from 'next';
import { EditRow, Remove } from '@/components/forms';
import { Empty, Figures, PageHeader, Pill, Sheet } from '@/components/ui';
import { api } from '@/lib/api';
import { npr, runs } from '@/lib/format';
import { removePromo } from './actions';
import { PromoForm, type Promo } from './PromoForm';

export const metadata: Metadata = { title: 'Discounts' };

const FOR = { ALL: 'bookings and orders', BOOKINGS: 'bookings', ORDERS: 'material orders' };

export default async function PromosPage() {
  const promos = await api<Promo[]>('GET', '/admin/promos');
  return (
    <>
      <PageHeader title="Discounts" description="Promo codes and festival offers. You pay for these: the worker or shop still gets the full price, and the discount is added to what you owe them under Settlements." />
      {promos.length ? (
        <Figures
          items={[
            ['Running now', String(promos.filter((p) => runs(p).tone === 'ok').length)],
            ['Times used', String(promos.reduce((s, p) => s + p.uses, 0))],
            ['Discounts given', npr(promos.reduce((s, p) => s + p.given, 0))],
          ]}
        />
      ) : null}
      <Sheet title="Your discounts" className="mb-6">
        {promos.length === 0 ? (
          <Empty>No discounts yet. Add the first one below.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {promos.map((p) => {
              const state = runs(p);
              return (
                <li key={p.id}>
                  <EditRow
                    summary={
                      <>
                        <span className="font-semibold">{p.code}</span>
                        <Pill tone={state.tone}>{state.label}</Pill>
                        {p.automatic ? <Pill tone="navy">Automatic</Pill> : null}
                        <span className="basis-full text-ink-muted">
                          {p.kind === 'PERCENT' ? `${p.value}%` : npr(p.value)} off {FOR[p.appliesTo]}
                          {p.maxDiscount ? `, at most ${npr(p.maxDiscount)}` : ''}
                          {p.minSpend ? `, from ${npr(p.minSpend)}` : ''}. Used {p.uses} {p.uses === 1 ? 'time' : 'times'}
                          {p.given ? `, ${npr(p.given)} given` : ''}.
                        </span>
                      </>
                    }
                  >
                    <PromoForm promo={p} />
                    {p.uses ? null : <Remove action={removePromo} id={p.id} ask={`Delete ${p.code}?`} />}
                  </EditRow>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
      <Sheet title="Add a discount">
        <div className="p-5">
          <PromoForm />
        </div>
      </Sheet>
    </>
  );
}
