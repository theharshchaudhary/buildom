import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Empty, Figures, PageHeader, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { npr, phone } from '@/lib/format';
import { getStaff } from '@/lib/staff';
import { settle } from '../actions';

export const metadata: Metadata = { title: 'Settlements' };

interface Parts {
  /** Below 0, the business pays them. */
  amount: number;
  commission: number;
  held: number;
  promos: number;
}
interface Settlements {
  totals: { due: number; payable: number; collected: number; held: number };
  rows: (Parts & { workerId: string; user: { id: string; fullName: string; phone: string }; bookings: number })[];
  shops: (Parts & { shopId: string; name: string; phone: string; orders: number })[];
}

export default async function SettlementsPage() {
  const [{ totals, rows, shops }, { can }] = await Promise.all([api<Settlements>('GET', '/admin/commission'), getStaff()]);
  const all = [
    ...rows.map((r) => ({ ...r, id: r.workerId, kind: 'worker', name: r.user.fullName, href: `/admin/users/${r.user.id}`, phone: r.user.phone, count: r.bookings, unit: ['job', 'jobs'] })),
    ...shops.map((s) => ({ ...s, id: s.shopId, kind: 'shop', href: `/admin/shops/${s.shopId}`, count: s.orders, unit: ['order', 'orders'] })),
  ].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  return (
    <>
      <PageHeader
        title="Settlements"
        description="What each worker and shop still owes in commission, less what customers paid for them in the app and the discounts you promised. One settlement clears it all. Send or collect the money yourself, then record it here."
      />
      <Figures
        items={[
          ['They owe you', npr(totals.due)],
          ['You owe them', npr(totals.payable)],
          ['Held from in-app payments', npr(totals.held)],
          ['Commission collected so far', npr(totals.collected)],
        ]}
      />
      <Sheet>
        {all.length === 0 ? (
          <Empty>Everyone is settled up.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {all.map((r) => {
              const pay = r.amount < 0;
              const parts = [
                r.commission ? `${npr(r.commission)} commission on ${r.count} ${r.unit[r.count === 1 ? 0 : 1]}` : null,
                r.held ? `${npr(r.held)} paid in the app` : null,
                r.promos ? `${npr(r.promos)} in discounts` : null,
              ].filter(Boolean);
              return (
                <li key={r.kind + r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[15px]">
                  <span className="min-w-56 flex-1">
                    <Link href={r.href} className="font-semibold text-navy-700 hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-[14px] text-ink-muted">{phone(r.phone)}</span>
                    <span className="block text-[14px] text-ink-muted">{parts.join(', ')}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-semibold tabular-nums">{npr(Math.abs(r.amount))}</span>
                    <Pill tone={pay ? 'hivis' : r.amount ? 'navy' : 'neutral'}>{pay ? 'You pay them' : r.amount ? 'They pay you' : 'Even'}</Pill>
                  </span>
                  {can('money.manage') ? (
                    <ActionForm action={settle} className="flex w-full flex-wrap gap-2 sm:w-auto">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="kind" value={r.kind} />
                      <input type="hidden" name="amount" value={r.amount} />
                      <input name="reference" aria-label="Reference" placeholder="Reference (optional)" maxLength={120} className={`${input} w-44 flex-1`} />
                      <Submit className={btn.secondary} ask={pay ? `Have you sent ${npr(-r.amount)} to ${r.name}? They will be told it is on its way.` : undefined}>
                        {pay ? 'I paid them' : r.amount ? 'They paid' : 'Clear'}
                      </Submit>
                    </ActionForm>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
    </>
  );
}
