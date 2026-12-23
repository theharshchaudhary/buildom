import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Empty, FilterTabs, PAY_METHOD, PageHeader, Pagination, PaymentPill, Sheet, btn, input, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime, npr, phone } from '@/lib/format';
import type { Paged, PaymentStatus } from '@/lib/types';
import { collectCommission } from './actions';

export const metadata: Metadata = { title: 'Payments' };

interface PaymentRow {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  status: PaymentStatus;
  createdAt: string;
  booking: { id: string; job: { title: string }; customer: { id: string; fullName: string }; worker: { user: { id: string; fullName: string } } };
}
interface Commission {
  totals: { due: number; collected: number; paidToWorkers: number };
  rows: { workerId: string; user: { id: string; fullName: string; phone: string }; bookings: number; amount: number }[];
  shops: { shopId: string; name: string; phone: string; orders: number; amount: number }[];
}
const FILTERS: { value: PaymentStatus | undefined; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'PENDING', label: 'Waiting for worker' },
  { value: 'CONFIRMED', label: 'Received' },
  { value: 'REJECTED', label: 'Worker says no' },
];

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = FILTERS.find((f) => f.value === sp.status)?.value;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const [data, commission, me] = await Promise.all([
    api<Paged<PaymentRow>>('GET', '/admin/payments', { query: { status, page, pageSize } }),
    api<Commission>('GET', '/admin/commission'),
    api<{ role: string }>('GET', '/me'),
  ]);
  const { totals } = commission;
  const rows = [
    ...commission.rows.map((r) => ({ id: r.workerId, kind: 'worker', name: r.user.fullName, href: `/admin/users/${r.user.id}`, phone: r.user.phone, what: `${r.bookings} ${r.bookings === 1 ? 'job' : 'jobs'}`, amount: r.amount })),
    ...commission.shops.map((s) => ({ id: s.shopId, kind: 'shop', name: s.name, href: `/admin/shops/${s.shopId}`, phone: s.phone, what: `${s.orders} material ${s.orders === 1 ? 'order' : 'orders'}`, amount: s.amount })),
  ].sort((a, b) => b.amount - a.amount);
  return (
    <>
      <PageHeader title="Payments" description="Customers pay workers and shops directly. This is what they recorded, and the commission owed to Buildom. Set the commission under Rules." />
      <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {[
          ['Paid to workers', npr(totals.paidToWorkers)],
          ['Commission owed', npr(totals.due)],
          ['Commission collected', npr(totals.collected)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-rule bg-white p-4 shadow-sm sm:p-5">
            <dt className="text-[15px] text-ink-muted">{k}</dt>
            <dd className="mt-1 font-[family-name:var(--font-display)] text-[24px] font-semibold tabular-nums text-navy-900">{v}</dd>
          </div>
        ))}
      </dl>

      {rows.length ? (
        <Sheet title="Commission owed" className="mb-6">
          <ul className="divide-y divide-rule">
            {rows.map((r) => (
              <li key={r.kind + r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[15px]">
                <span>
                  <Link href={r.href} className="font-semibold text-navy-700 hover:underline">
                    {r.name}
                  </Link>
                  <span className="block text-[14px] text-ink-muted">
                    {phone(r.phone)}, {r.what}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold tabular-nums">{npr(r.amount)}</span>
                  {me.role === 'ADMIN' ? (
                    <ActionForm action={collectCommission} className="flex flex-wrap gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="kind" value={r.kind} />
                      <input type="hidden" name="amount" value={r.amount} />
                      <input name="reference" aria-label="Reference" placeholder="Reference (optional)" className={`${input} w-44`} />
                      <Submit className={btn.secondary}>Mark as paid</Submit>
                    </ActionForm>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}

      <FilterTabs current={status} items={FILTERS.map((f) => ({ ...f, href: f.value ? `/admin/payments?status=${f.value}` : '/admin/payments', count: f.value === status ? data.total : undefined }))} />
      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>No payments in this list.</Empty>
        ) : (
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className={th}>Booking</th>
                <th className={th}>From and to</th>
                <th className={th}>How</th>
                <th className={`${th} text-right`}>Amount</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td className={td}>
                    <Link href={`/admin/bookings/${p.booking.id}`} className="font-semibold text-navy-700 hover:underline">
                      {p.booking.job.title}
                    </Link>
                    <span className="block text-[14px] whitespace-nowrap text-ink-muted">{dateTime(p.createdAt)}</span>
                  </td>
                  <td className={td}>
                    {p.booking.customer.fullName} to {p.booking.worker.user.fullName}
                  </td>
                  <td className={td}>
                    {PAY_METHOD[p.method]}
                    {p.reference ? <span className="block text-[14px] text-ink-muted">{p.reference}</span> : null}
                  </td>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{npr(p.amount)}</td>
                  <td className={td}>
                    <PaymentPill status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(n) => `/admin/payments?${status ? `status=${status}&` : ''}page=${n}`} />
      </Sheet>
    </>
  );
}
