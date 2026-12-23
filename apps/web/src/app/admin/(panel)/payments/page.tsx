import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, FilterTabs, PageHeader, Pagination, PaymentPill, Sheet, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime, npr } from '@/lib/format';
import { listNames } from '@/lib/staff';
import type { Paged, PaymentStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Payments' };

interface PaymentRow {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  status: PaymentStatus;
  createdAt: string;
  online: boolean;
  milestone: { title: string } | null;
  booking: { id: string; job: { title: string }; customer: { id: string; fullName: string }; worker: { user: { id: string; fullName: string } } };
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
  const [data, nameOf] = await Promise.all([
    api<Paged<PaymentRow>>('GET', '/admin/payments', { query: { status, page, pageSize } }),
    listNames(),
  ]);
  return (
    <>
      <PageHeader title="Payments" description="What customers and workers recorded on their bookings, whether paid by hand or in the app. Commission is under Settlements." />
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
                    {nameOf('PAYMENT_METHOD', p.method)}
                    {p.online ? ' in the app' : ''}
                    {p.milestone ? <span className="block text-[14px] text-ink-muted">{p.milestone.title}</span> : null}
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
