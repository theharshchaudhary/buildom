import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Trends } from '@/lib/types';
import { Icon, type IconName } from './Icon';

const card = 'rounded-xl border border-rule bg-white shadow-sm';

const iconTone = {
  hivis: 'bg-hivis-soft text-hivis-ink',
  bad: 'bg-bad-soft text-bad',
  navy: 'bg-navy-50 text-navy-700',
  ok: 'bg-ok-soft text-ok',
  quiet: 'bg-concrete text-ink-muted',
};

/** One number, what it means, and where to go about it. */
export function StatCard({ href, icon, tone, label, value, note }: { href: string; icon: IconName; tone: keyof typeof iconTone; label: string; value: string; note?: ReactNode }) {
  return (
    <Link href={href} className={`${card} flex min-w-0 flex-col p-4 transition-shadow sm:p-5 hover:border-navy-200 hover:shadow-md`}>
      <span className="flex items-start justify-between gap-3">
        <span className="text-[15px] font-medium text-ink-muted">{label}</span>
        <span className={`grid size-9 shrink-0 place-items-center sm:size-10 rounded-lg ${iconTone[tone]}`}>
          <Icon name={icon} />
        </span>
      </span>
      <span className="mt-1 font-[family-name:var(--font-display)] text-[22px] sm:text-[28px] font-semibold leading-tight tabular-nums text-navy-900">{value}</span>
      {note ? <span className="mt-1 text-[14px] text-ink-muted">{note}</span> : null}
    </Link>
  );
}

/** "+4 this week", compared with the seven days before. */
export function WeekChange({ now, before, format = String }: { now: number; before: number; format?: (n: number) => string }) {
  return (
    <>
      <span className={`font-semibold ${now > before ? 'text-ok' : 'text-ink'}`}>+{format(now)}</span> this week, {format(before)} last week
    </>
  );
}

export function Card({ title, link, children, className = '' }: { title: string; link?: { href: string; label: string }; children: ReactNode; className?: string }) {
  return (
    <section className={`${card} flex min-w-0 flex-col overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        {link ? (
          <Link href={link.href} className="text-[14px] font-semibold text-navy-700 hover:underline">
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

const shortDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** Bookings requested per day. Hover or focus a bar for the day's figure. */
export function DailyBookings({ days }: { days: Trends['days'] }) {
  const max = Math.max(...days.map((d) => d.bookings));
  // Round the top of the scale to an even number so the halfway line is whole.
  const top = Math.max(4, Math.ceil(max / 2) * 2);
  return (
    <div className="flex flex-1 gap-3 px-5 pb-5">
      <div aria-hidden className="flex h-52 flex-col justify-between xl:h-64 text-right text-[13px] leading-none tabular-nums text-ink-muted">
        <span>{top}</span>
        <span>{top / 2}</span>
        <span>0</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-52 xl:h-64 border-b border-ink-subtle">
          <div aria-hidden className="absolute inset-x-0 top-0 border-t border-rule" />
          <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-rule" />
          <ul className="relative flex h-full gap-1 sm:gap-2">
            {days.map((d, i) => (
              <li key={d.date} tabIndex={0} className="group relative flex h-full flex-1 items-end justify-center focus-visible:outline-offset-0">
                <span className="sr-only">
                  {shortDay(d.date)}: {d.bookings} bookings
                </span>
                <span aria-hidden className="w-full max-w-7 rounded-t-[4px] bg-navy-500 group-hover:bg-navy-700" style={{ height: `${(d.bookings / top) * 100}%` }} />
                <span
                  aria-hidden
                  className={`pointer-events-none absolute z-10 hidden rounded-md bg-navy-900 px-2.5 py-1 text-[13px] whitespace-nowrap text-white group-hover:block group-focus:block ${
                    i < 2 ? 'left-0' : i > days.length - 3 ? 'right-0' : ''
                  }`}
                  style={{ bottom: `min(${(d.bookings / top) * 100}% + 6px, 100% - 30px)` }}
                >
                  <b className="font-semibold">{d.bookings}</b> on {shortDay(d.date)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden className="mt-2 flex justify-between text-[13px] text-ink-muted">
          <span>{shortDay(days[0].date)}</span>
          <span>{shortDay(days[Math.floor(days.length / 2)].date)}</span>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}
