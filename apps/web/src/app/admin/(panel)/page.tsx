import type { BookingStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader, Sheet, bookingStatusLabel } from '@/components/ui';
import { api } from '@/lib/api';
import { describeAction } from '@/lib/activity';
import { ago, npr } from '@/lib/format';
import type { ActivityEntry, Stats } from '@/lib/types';

export const metadata: Metadata = { title: 'Today' };

const STATUS_ORDER: BookingStatus[] = ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED', 'REJECTED', 'EXPIRED', 'CANCELLED'];

export default async function TodayPage() {
  const [stats, activity] = await Promise.all([
    api<Stats>('GET', '/admin/stats'),
    api<ActivityEntry[]>('GET', '/admin/activity', { query: { pageSize: 8 } }),
  ]);
  const b = stats.bookings;

  const queues = [
    {
      href: '/admin/verifications',
      count: stats.pendingVerification,
      what: 'workers waiting for verification',
      none: 'No workers waiting for verification',
      why: 'They cannot appear in search or quote on jobs until approved.',
    },
    {
      href: '/admin/bookings?status=DISPUTED',
      count: b.DISPUTED ?? 0,
      what: 'disputed bookings',
      none: 'No disputed bookings',
      why: 'A customer or worker has reported a problem with the work.',
    },
    {
      href: '/admin/complaints',
      count: stats.openComplaints,
      what: 'open complaints',
      none: 'No open complaints',
      why: 'Open, under investigation or escalated.',
    },
    {
      href: '/admin/bookings?status=REQUESTED',
      count: b.REQUESTED ?? 0,
      what: 'booking requests waiting on providers',
      none: 'No booking requests waiting on providers',
      why: 'These expire automatically if the provider does not answer in 24 hours.',
      watchOnly: true,
    },
  ];
  const needsYou = queues.filter((q) => q.count > 0 && !q.watchOnly).length;
  const maxStatus = Math.max(1, ...STATUS_ORDER.map((s) => b[s] ?? 0));

  return (
    <>
      <PageHeader
        title="Today"
        description={
          needsYou === 0
            ? 'Nothing is waiting on staff right now.'
            : `${needsYou} ${needsYou === 1 ? 'queue needs' : 'queues need'} attention.`
        }
      />

      {/* Work queues: the reason this page exists */}
      <Sheet className="reveal mb-6 overflow-hidden">
        <ul>
          {queues.map((q) => {
            const hot = q.count > 0 && !q.watchOnly;
            return (
              <li key={q.href} className="relative border-b border-rule last:border-b-0">
                {hot ? <span className="hazard absolute inset-y-0 left-0 w-1.5" aria-hidden /> : null}
                <Link href={q.href} className="flex items-center gap-5 py-4 pr-5 pl-7 hover:bg-concrete/50">
                  <span
                    className={`w-14 shrink-0 text-right font-[family-name:var(--font-display)] text-[30px] font-semibold tabular-nums ${
                      hot ? 'text-hivis-ink' : q.count > 0 ? 'text-navy-700' : 'text-ink-subtle'
                    }`}
                  >
                    {q.count}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-semibold text-ink">{q.count === 0 ? q.none : q.what.charAt(0).toUpperCase() + q.what.slice(1)}</span>
                    <span className="block text-[14px] text-ink-muted">{q.why}</span>
                  </span>
                  <span className="hidden text-[14px] font-semibold text-navy-700 sm:block">{hot ? 'Open queue' : 'View'}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Sheet title="Marketplace" className="overflow-hidden">
            <dl className="grid grid-cols-2 gap-px bg-rule sm:grid-cols-3">
              {[
                ['Customers', stats.customers.toLocaleString('en-IN')],
                ['Workers', stats.workers.toLocaleString('en-IN')],
                ['Verified workers', stats.verifiedWorkers.toLocaleString('en-IN')],
                ['Services offered', String(stats.activeCategories)],
                ['Completed work value', npr(stats.completedBookingValue)],
                ['Average booking', npr(stats.averageBookingValue)],
              ].map(([label, value]) => (
                <div key={label} className="bg-white px-5 py-4">
                  <dt className="text-[14px] text-ink-muted">{label}</dt>
                  <dd className="mt-0.5 font-[family-name:var(--font-display)] text-[20px] font-semibold tabular-nums text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
          </Sheet>

          <Sheet title="Bookings by status" aside={<Link href="/admin/bookings" className="text-[14px] font-semibold text-navy-700">All bookings</Link>}>
            <table className="w-full">
              <caption className="sr-only">Number of bookings in each status</caption>
              <tbody>
                {STATUS_ORDER.map((s) => {
                  const n = b[s] ?? 0;
                  return (
                    <tr key={s} className="border-b border-rule last:border-b-0">
                      <th scope="row" className="w-48 px-5 py-2.5 text-left text-[15px] font-normal text-ink">
                        <Link href={`/admin/bookings?status=${s}`} className="hover:text-navy-700 hover:underline">
                          {bookingStatusLabel(s)}
                        </Link>
                      </th>
                      <td className="py-2.5 pr-3">
                        <div className="h-2.5 w-full rounded-r bg-concrete">
                          {n > 0 ? (
                            <div className="h-2.5 rounded-r bg-navy-300" style={{ width: `${Math.max(2, (n / maxStatus) * 100)}%` }} title={`${bookingStatusLabel(s)}: ${n}`} />
                          ) : null}
                        </div>
                      </td>
                      <td className="w-14 px-5 py-2.5 text-right font-semibold tabular-nums">{n}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Sheet>
        </div>

        <Sheet title="Recent staff and system activity" aside={<Link href="/admin/activity" className="text-[14px] font-semibold text-navy-700">Audit log</Link>}>
          {activity.length === 0 ? (
            <p className="px-5 py-8 text-ink-muted">Nothing recorded yet.</p>
          ) : (
            <ol className="divide-y divide-rule">
              {activity.map((a) => (
                <li key={a.id} className="px-5 py-3">
                  <p className="text-[15px]">
                    <span className="font-semibold">{a.actor?.fullName ?? 'System'}</span> {describeAction(a.action)}
                  </p>
                  <p className="text-[13px] text-ink-subtle">{ago(a.createdAt)}</p>
                </li>
              ))}
            </ol>
          )}
        </Sheet>
      </div>
    </>
  );
}
