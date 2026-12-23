import type { BookingStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, DailyBookings, StatCard, WeekChange } from '@/components/cards';
import { BookingPill, PageHeader, bookingStatusLabel } from '@/components/ui';
import { describeAction } from '@/lib/activity';
import { api } from '@/lib/api';
import { ago, npr } from '@/lib/format';
import type { ActivityEntry, BookingRow, ComplaintRow, Paged, QueueItem, ShopRow, Stats, Trends } from '@/lib/types';

export const metadata: Metadata = { title: 'Dashboard' };

const STATUSES: BookingStatus[] = ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED', 'REJECTED', 'EXPIRED', 'CANCELLED'];
const TASKS_SHOWN = 5;

export default async function DashboardPage() {
  const [stats, trends, activity, recent, verifications, disputes, complaints, shops] = await Promise.all([
    api<Stats>('GET', '/admin/stats'),
    api<Trends>('GET', '/admin/trends'),
    api<ActivityEntry[]>('GET', '/admin/activity', { query: { pageSize: 25 } }),
    api<Paged<BookingRow>>('GET', '/admin/bookings', { query: { pageSize: 6 } }),
    api<Paged<QueueItem>>('GET', '/admin/verifications', { query: { status: 'PENDING', pageSize: TASKS_SHOWN } }),
    api<Paged<BookingRow>>('GET', '/admin/bookings', { query: { status: 'DISPUTED', pageSize: 100 } }),
    api<Paged<ComplaintRow>>('GET', '/admin/complaints', { query: { status: 'ACTIVE', pageSize: 100 } }),
    api<Paged<ShopRow>>('GET', '/admin/shops', { query: { status: 'PENDING', pageSize: TASKS_SHOWN } }),
  ]);
  const b = stats.bookings;
  const totalBookings = STATUSES.reduce((sum, s) => sum + (b[s] ?? 0), 0);
  const waiting = verifications.total + disputes.total + complaints.total + shops.total;

  const tasks = [
    ...verifications.items.map((w) => ({ id: w.id, href: `/admin/verifications/${w.user.id}`, title: w.user.fullName, detail: `Verify worker, ${w.skills.map((s) => s.category.nameEn).join(', ') || 'no skills listed'}`, since: w.updatedAt })),
    ...disputes.items.map((d) => ({ id: d.id, href: `/admin/bookings/${d.id}`, title: d.job.title, detail: `Settle dispute, ${d.customer.fullName}`, since: d.updatedAt })),
    ...complaints.items.map((c) => ({ id: c.id, href: `/admin/complaints?status=${c.status}&open=${c.id}#${c.id}`, title: c.subject, detail: `Complaint from ${c.author.fullName}`, since: c.createdAt })),
    ...shops.items.map((s) => ({ id: s.id, href: `/admin/shops/${s.id}`, title: s.name, detail: `Check shop, ${s.user.fullName}`, since: s.updatedAt })),
  ].sort((x, y) => x.since.localeCompare(y.since));

  return (
    <>
      <PageHeader title="Dashboard" description={waiting === 0 ? 'Nothing is waiting for staff.' : `${waiting} ${waiting === 1 ? 'item needs' : 'items need'} action.`} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard href="/admin/verifications" icon="verify" tone={verifications.total ? 'hivis' : 'quiet'} label="To verify" value={String(verifications.total)} note="Workers waiting for approval" />
        <StatCard href="/admin/bookings?status=DISPUTED" icon="dispute" tone={disputes.total ? 'bad' : 'quiet'} label="Disputes" value={String(disputes.total)} note="Bookings to settle" />
        <StatCard href="/admin/complaints" icon="complaint" tone={complaints.total ? 'hivis' : 'quiet'} label="Complaints" value={String(complaints.total)} note="Not resolved yet" />
        <StatCard href="/admin/bookings?status=REQUESTED" icon="hourglass" tone="quiet" label="Open requests" value={String(b.REQUESTED ?? 0)} note="Waiting for a worker to accept" />

        <StatCard href="/admin/bookings" icon="booking" tone="navy" label="Bookings" value={totalBookings.toLocaleString('en-IN')} note={<WeekChange {...trends.week.bookings} />} />
        <StatCard href="/admin/bookings?status=COMPLETED" icon="money" tone="ok" label="Completed work" value={npr(stats.completedBookingValue)} note={<WeekChange {...trends.week.completedValue} format={npr} />} />
        <StatCard href="/admin/users?role=CUSTOMER" icon="people" tone="navy" label="Customers" value={stats.customers.toLocaleString('en-IN')} note={<WeekChange {...trends.week.customers} />} />
        <StatCard href="/admin/users?role=WORKER" icon="service" tone="navy" label="Workers" value={stats.workers.toLocaleString('en-IN')} note={`${stats.verifiedWorkers.toLocaleString('en-IN')} verified`} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Bookings per day" className="xl:col-span-2">
          <DailyBookings days={trends.days} />
        </Card>
        <Card title="Bookings by status" link={{ href: '/admin/bookings', label: 'View all' }}>
          <ul className="px-2 pb-3">
            {STATUSES.map((s) => (
              <li key={s}>
                <Link href={`/admin/bookings?status=${s}`} className="flex items-center justify-between rounded-md px-3 py-1.5 hover:bg-concrete/70">
                  <BookingPill status={s} />
                  <span className="font-semibold tabular-nums">
                    {b[s] ?? 0}
                    <span className="sr-only"> {bookingStatusLabel(s)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Latest bookings" link={{ href: '/admin/bookings', label: 'View all' }} className="xl:col-span-2">
          {recent.items.length === 0 ? (
            <p className="px-5 pb-6 text-ink-muted">Bookings will appear here once customers start booking.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-[15px]">
                <thead>
                  <tr className="border-y border-rule bg-concrete/60 text-left text-[13px] text-ink-muted">
                    <th className="px-5 py-2 font-semibold">Job</th>
                    <th className="px-3 py-2 font-semibold">Customer</th>
                    <th className="px-3 py-2 font-semibold">Worker</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-5 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.items.map((r) => (
                    <tr key={r.id} className="border-b border-rule last:border-b-0 hover:bg-concrete/40">
                      <td className="max-w-56 truncate px-5 py-3">
                        <Link href={`/admin/bookings/${r.id}`} className="font-semibold text-navy-700 hover:underline">
                          {r.job.title}
                        </Link>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{r.customer.fullName}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{r.worker.user.fullName}</td>
                      <td className="px-3 py-3">
                        <BookingPill status={r.status} />
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap tabular-nums">{npr(r.agreedAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Needs action">
          {tasks.length === 0 ? (
            <p className="px-5 pb-6 text-ink-muted">New verifications, shops, disputes and complaints will appear here.</p>
          ) : (
            <ol className="divide-y divide-rule border-t border-rule">
              {tasks.slice(0, TASKS_SHOWN).map((task) => (
                <li key={task.id}>
                  <Link href={task.href} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-concrete/50">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{task.title}</span>
                      <span className="block truncate text-[14px] text-ink-muted">{task.detail}</span>
                    </span>
                    <span className="shrink-0 text-[13px] text-ink-muted">{ago(task.since)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="Recent activity" link={{ href: '/admin/activity', label: 'Audit log' }} className="xl:col-span-3">
          {activity.length === 0 ? (
            <p className="px-5 pb-6 text-ink-muted">Nothing recorded yet.</p>
          ) : (
            <ol className="grid gap-x-10 px-5 pb-3 md:grid-cols-2">
              {collapse(activity)
                .slice(0, 8)
                .map(({ entry, times }) => (
                  <li key={entry.id} className="flex items-baseline justify-between gap-4 border-t border-rule py-2.5 text-[15px]">
                    <span className="min-w-0">
                      <span className="font-semibold">{entry.actor?.fullName ?? 'System'}</span> {describeAction(entry.action)}
                      {times > 1 ? <span className="text-ink-muted"> ({times} times)</span> : null}
                    </span>
                    <span className="shrink-0 text-[13px] text-ink-muted">{ago(entry.createdAt)}</span>
                  </li>
                ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}

/** Runs of the same person doing the same thing become one line. */
function collapse(entries: ActivityEntry[]) {
  const out: { entry: ActivityEntry; times: number }[] = [];
  for (const entry of entries) {
    const last = out.at(-1);
    if (last && last.entry.action === entry.action && last.entry.actor?.fullName === entry.actor?.fullName) last.times += 1;
    else out.push({ entry, times: 1 });
  }
  return out;
}
