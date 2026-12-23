import type { Metadata } from 'next';
import Link from 'next/link';
import { Banner, Empty, PageHeader, Sheet, btn, input, td, th } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { daysAgo, isDay, npr, today } from '@/lib/format';
import type { Report } from '@/lib/types';

export const metadata: Metadata = { title: 'Reports' };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const from = isDay(sp.from) ? sp.from : daysAgo(29);
  const to = isDay(sp.to) ? sp.to : today();
  const quick = [
    { label: 'Last 7 days', from: daysAgo(6) },
    { label: 'Last 30 days', from: daysAgo(29) },
    { label: 'Last 90 days', from: daysAgo(89) },
  ];
  let report: Report | null = null;
  try {
    report = await api<Report>('GET', '/admin/reports/bookings', { query: { from, to } });
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 400)) throw e;
  }
  const t = report?.totals;
  return (
    <>
      <PageHeader
        title="Reports"
        description="Bookings requested in a period, by service and worker."
        actions={
          report?.rows.length ? (
            <a href={`/admin/export/bookings?from=${from}&to=${to}`} className={btn.secondary}>
              Download CSV
            </a>
          ) : null
        }
      />
      <Sheet className="mb-4">
        <form action="/admin/reports" className="flex flex-wrap items-end gap-3 p-5">
          <label>
            <span className="mb-1.5 block text-[14px] font-semibold">From</span>
            <input key={from} type="date" name="from" defaultValue={from} max={today()} className={input} />
          </label>
          <label>
            <span className="mb-1.5 block text-[14px] font-semibold">To</span>
            <input key={to} type="date" name="to" defaultValue={to} max={today()} className={input} />
          </label>
          <button type="submit" className={btn.primary}>
            Show
          </button>
          <span className="flex flex-wrap gap-1">
            {quick.map((q) => (
              <Link key={q.label} href={`/admin/reports?from=${q.from}&to=${today()}`} aria-current={q.from === from && to === today() ? 'true' : undefined} className={`${btn.quiet} aria-[current]:bg-navy-50`}>
                {q.label}
              </Link>
            ))}
          </span>
        </form>
      </Sheet>
      {!report || !t ? (
        <Banner tone="bad">The start date must be before the end date, and the period at most one year.</Banner>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {[
              ['Bookings requested', t.bookings.toLocaleString('en-IN')],
              ['Completed', `${t.completed.toLocaleString('en-IN')}${t.bookings ? ` (${Math.round((t.completed / t.bookings) * 100)}%)` : ''}`],
              ['Fell through', t.fellThrough.toLocaleString('en-IN')],
              ['Completed work', npr(t.value)],
              ['New customers', t.newCustomers.toLocaleString('en-IN')],
              ['New workers', t.newWorkers.toLocaleString('en-IN')],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-rule bg-white p-4 shadow-sm sm:p-5">
                <dt className="text-[15px] text-ink-muted">{k}</dt>
                <dd className="mt-1 font-[family-name:var(--font-display)] text-[20px] font-semibold tabular-nums text-navy-900 sm:text-[24px]">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            <Breakdown title="By service" rows={report.services} />
            <Breakdown title="Top workers" rows={report.workers} />
          </div>
        </>
      )}
    </>
  );
}

function Breakdown({ title, rows }: { title: string; rows: Report['services'] }) {
  return (
    <Sheet title={title} className="overflow-x-auto">
      {rows.length === 0 ? (
        <Empty>No bookings in this period.</Empty>
      ) : (
        <table className="w-full text-[15px]">
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={`${th} text-right`}>Bookings</th>
              <th className={`${th} text-right`}>Completed</th>
              <th className={`${th} text-right`}>Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td className={`${td} font-semibold`}>{r.name}</td>
                <td className={`${td} text-right tabular-nums`}>{r.bookings}</td>
                <td className={`${td} text-right tabular-nums`}>{r.completed}</td>
                <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{npr(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Sheet>
  );
}
