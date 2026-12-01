import type { BookingStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingPill, Empty, FilterTabs, PageHeader, Pagination, Sheet, bookingStatusLabel, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, dateTime, npr } from '@/lib/format';
import type { BookingRow, Paged } from '@/lib/types';

export const metadata: Metadata = { title: 'Bookings' };

const FILTERS: (BookingStatus | undefined)[] = [undefined, 'DISPUTED', 'REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REJECTED'];

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = FILTERS.includes(sp.status as BookingStatus) ? (sp.status as BookingStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const data = await api<Paged<BookingRow>>('GET', '/admin/bookings', { query: { status, page, pageSize } });

  return (
    <>
      <PageHeader title="Bookings" description="Every booking between a customer and a worker. Disputes need a staff decision." />
      <FilterTabs
        current={status}
        items={FILTERS.map((s) => ({
          label: s ? bookingStatusLabel(s) : 'All',
          value: s,
          href: s ? `/admin/bookings?status=${s}` : '/admin/bookings',
          count: s === status ? data.total : undefined,
        }))}
      />
      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>No bookings here.</Empty>
        ) : (
          <table className="w-full min-w-[820px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>Job</th>
                <th className={th}>Customer</th>
                <th className={th}>Worker</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Amount</th>
                <th className={th}>Last change</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((b) => (
                <tr key={b.id} className="hover:bg-concrete/40">
                  <td className={td}>
                    <Link href={`/admin/bookings/${b.id}`} className="font-semibold text-navy-700 hover:underline">
                      {b.job.title}
                    </Link>
                    <span className="block text-[14px] text-ink-muted">{b.job.category.nameEn}</span>
                  </td>
                  <td className={td}>{b.customer.fullName}</td>
                  <td className={td}>{b.worker.user.fullName}</td>
                  <td className={td}>
                    <BookingPill status={b.status} />
                    {b.status === 'REQUESTED' ? <span className="mt-1 block text-[13px] text-ink-muted">Expires {dateTime(b.respondBy)}</span> : null}
                  </td>
                  <td className={`${td} text-right tabular-nums whitespace-nowrap`}>{npr(b.agreedAmount)}</td>
                  <td className={`${td} whitespace-nowrap text-ink-muted`}>{ago(b.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => `/admin/bookings?${status ? `status=${status}&` : ''}page=${p}`} />
      </Sheet>
    </>
  );
}
