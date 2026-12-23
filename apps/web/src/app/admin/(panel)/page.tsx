import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingTower } from '@/components/BookingTower';
import { describeAction } from '@/lib/activity';
import { api } from '@/lib/api';
import { ago, npr } from '@/lib/format';
import type { ActivityEntry, BookingRow, ComplaintRow, Paged, QueueItem, Stats } from '@/lib/types';

export const metadata: Metadata = { title: 'Today' };

const SHOWN = 6;

interface Task {
  key: string;
  href: string;
  title: string;
  detail: string;
  since: string;
  action: string;
}

const nepal = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'Asia/Kathmandu' }).format(new Date());

export default async function TodayPage() {
  const [stats, activity, verifications, disputes, complaints] = await Promise.all([
    api<Stats>('GET', '/admin/stats'),
    api<ActivityEntry[]>('GET', '/admin/activity', { query: { pageSize: 20 } }),
    api<Paged<QueueItem>>('GET', '/admin/verifications', { query: { status: 'PENDING', pageSize: SHOWN } }),
    api<Paged<BookingRow>>('GET', '/admin/bookings', { query: { status: 'DISPUTED', pageSize: 100 } }),
    api<Paged<ComplaintRow>>('GET', '/admin/complaints', { query: { status: 'ACTIVE', pageSize: 100 } }),
  ]);

  const tasks: Task[] = [
    ...verifications.items.map((w) => ({
      key: `v-${w.id}`,
      href: `/admin/verifications/${w.user.id}`,
      title: w.user.fullName,
      detail: `Worker to verify: ${w.skills.map((s) => s.category.nameEn).join(', ') || 'no skills listed'}`,
      since: w.updatedAt,
      action: 'Review',
    })),
    ...disputes.items.map((b) => ({
      key: `d-${b.id}`,
      href: `/admin/bookings/${b.id}`,
      title: b.job.title,
      detail: `Dispute between ${b.customer.fullName} and ${b.worker.user.fullName}`,
      since: b.updatedAt,
      action: 'Settle',
    })),
    ...complaints.items.map((c) => ({
      key: `c-${c.id}`,
      href: `/admin/complaints?status=${c.status}&open=${c.id}#${c.id}`,
      title: c.subject,
      detail: `Complaint from ${c.author.fullName}${c.status === 'OPEN' ? '' : `, ${c.status.toLowerCase()}`}`,
      since: c.createdAt,
      action: 'Open',
    })),
  ].sort((a, b) => a.since.localeCompare(b.since));
  const total = verifications.total + disputes.total + complaints.total;

  const hour = Number(nepal({ hour: 'numeric', hourCycle: 'h23' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const queues = [
    { label: 'Verifications', href: '/admin/verifications', n: verifications.total },
    { label: 'Disputes', href: '/admin/bookings?status=DISPUTED', n: disputes.total },
    { label: 'Complaints', href: '/admin/complaints', n: complaints.total },
  ];

  const figures: [string, string, string?][] = [
    ['Work completed', npr(stats.completedBookingValue), `${npr(stats.averageBookingValue)} on average`],
    ['Verified workers', stats.verifiedWorkers.toLocaleString('en-IN'), `of ${stats.workers.toLocaleString('en-IN')} signed up`],
    ['Customers', stats.customers.toLocaleString('en-IN')],
    ['Services offered', String(stats.activeCategories)],
  ];

  return (
    <>
      <header className="mb-8">
        <h1 className="text-[34px] font-semibold leading-tight">{greeting}</h1>
        <p className="mt-1 text-[17px] text-ink-muted">
          {nepal({ weekday: 'long', day: 'numeric', month: 'long' })}.{' '}
          {total === 0 ? 'Nothing is waiting for you.' : `${total} ${total === 1 ? 'thing is' : 'things are'} waiting for you.`}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="waiting" className="flex flex-col">
          <div className="hazard h-1.5 rounded-full" aria-hidden hidden={total === 0} />
          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="waiting" className="text-[20px] font-semibold">
              Waiting for you
            </h2>
            {total > 0 ? <p className="text-[14px] text-ink-muted">Longest wait first</p> : null}
          </div>

          {tasks.length === 0 ? (
            <p className="mt-3 border-t border-rule py-8 text-ink-muted">New verifications, disputes and complaints will appear here.</p>
          ) : (
            <ol className="mt-3 divide-y divide-rule border-y border-rule">
              {tasks.slice(0, SHOWN).map((task) => (
                <li key={task.key}>
                  <Link href={task.href} className="group flex items-center gap-4 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px] font-semibold leading-snug text-ink group-hover:text-navy-700">{task.title}</span>
                      <span className="block truncate text-[14px] text-ink-muted">{task.detail}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-semibold text-navy-700 group-hover:underline">{task.action}</span>
                      <span className="block text-[13px] text-ink-muted">{ago(task.since)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <nav aria-label="Full queues" className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
            {queues.map((q) => (
              <Link key={q.label} href={q.href} className="text-ink-muted hover:text-navy-700 hover:underline">
                {q.label} <span className="font-semibold tabular-nums text-ink">{q.n}</span>
              </Link>
            ))}
          </nav>
        </section>

        <BookingTower bookings={stats.bookings} />
      </div>

      <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-6 border-t-2 border-navy-900 pt-5 md:grid-cols-4">
        {figures.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-[14px] text-ink-muted">{label}</dt>
            <dd className="font-[family-name:var(--font-display)] text-[26px] font-semibold leading-tight tabular-nums text-navy-900">{value}</dd>
            {note ? <dd className="text-[13px] text-ink-muted">{note}</dd> : null}
          </div>
        ))}
      </dl>

      <section aria-labelledby="lately" className="mt-10">
        <div className="flex items-baseline justify-between">
          <h2 id="lately" className="text-[20px] font-semibold">
            Lately
          </h2>
          <Link href="/admin/activity" className="text-[14px] font-semibold text-navy-700 hover:underline">
            Audit log
          </Link>
        </div>
        {activity.length === 0 ? (
          <p className="mt-3 text-ink-muted">Nothing recorded yet.</p>
        ) : (
          <ol className="mt-3 grid gap-x-10 md:grid-cols-2">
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
      </section>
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
