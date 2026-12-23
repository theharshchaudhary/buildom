import type { BookingStatus } from '@buildom/shared';
import Link from 'next/link';
import type { Stats } from '@/lib/types';
import { bookingStatusLabel } from './ui';

const WINDOWS = 10;
/** Top floor first: a booking climbs from the ground floor to the roof. */
const FLOORS: BookingStatus[] = ['COMPLETED', 'DISPUTED', 'IN_PROGRESS', 'CONFIRMED', 'REQUESTED'];
const FELL_THROUGH: BookingStatus[] = ['REJECTED', 'EXPIRED', 'CANCELLED'];

/**
 * Bookings drawn as a building at night. Each floor is a stage and each lit
 * window is a booking (or several, once a floor outgrows its windows).
 */
export function BookingTower({ bookings }: { bookings: Stats['bookings'] }) {
  const count = (s: BookingStatus) => bookings[s] ?? 0;
  const perWindow = Math.max(1, Math.ceil(Math.max(...FLOORS.map(count)) / WINDOWS));
  const total = [...FLOORS, ...FELL_THROUGH].reduce((sum, s) => sum + count(s), 0);

  return (
    <section aria-labelledby="tower" className="relative isolate flex flex-col overflow-hidden rounded-md bg-navy-900 text-white">
      <div className="px-6 pt-5">
        <h2 id="tower" className="text-[18px] font-semibold text-white">
          Bookings on site
        </h2>
        <p className="text-[14px] text-navy-200">
          {total === 0 ? 'Windows light up as bookings come in.' : perWindow === 1 ? 'Each lit window is one booking.' : `Each lit window is up to ${perWindow} bookings.`}
        </p>
      </div>

      {/* Hills behind the building */}
      <svg aria-hidden viewBox="0 0 600 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-10 -z-10 h-64 w-full">
        <path d="M0 200V120L70 70l45 34 75-78 60 62 40-28 85 74 60-52 55 40 60-72 50 44v106z" fill="var(--color-navy-800)" />
        <path d="M0 200v-46l90-34 80 30 110-44 100 46 90-30 130 36v42z" fill="var(--color-navy-700)" opacity=".55" />
      </svg>

      <div className="mt-auto px-6 pt-8">
        {/* Roof: the gable from the logo, sitting over the window columns */}
        <div className="grid grid-cols-[6.5rem_1fr_2rem] gap-x-3 sm:grid-cols-[8.5rem_1fr_2rem]">
          <svg aria-hidden viewBox="0 0 100 16" preserveAspectRatio="none" className="col-start-2 h-10 w-full">
            <path d="M0 16 50 0l50 16z" fill="var(--color-navy-500)" />
          </svg>
        </div>
        <ul>
          {FLOORS.map((status, floor) => {
            const n = count(status);
            const lit = Math.ceil(n / perWindow);
            const disputed = status === 'DISPUTED';
            return (
              <li key={status}>
                <Link
                  href={`/admin/bookings?status=${status}`}
                  className="group grid grid-cols-[6.5rem_1fr_2rem] items-stretch gap-x-3 focus-visible:outline-white sm:grid-cols-[8.5rem_1fr_2rem]"
                >
                  <span className={`self-center text-[14px] leading-tight group-hover:underline ${disputed && n > 0 ? 'font-semibold text-white' : 'text-navy-100'}`}>
                    {bookingStatusLabel(status)}
                  </span>
                  <span
                    aria-hidden
                    className={`grid gap-1.5 border-b border-navy-900 bg-navy-500 px-2.5 py-2.5 sm:gap-2 sm:px-3 sm:py-3 ${floor === FLOORS.length - 1 ? 'border-b-0' : ''}`}
                    style={{ gridTemplateColumns: `repeat(${WINDOWS}, 1fr)` }}
                  >
                    {Array.from({ length: WINDOWS }, (_, i) => (
                      <span
                        key={i}
                        className={`h-5 rounded-[1px] sm:h-8 ${i < lit ? `window-lit ${disputed ? 'bg-hivis' : 'bg-lamp'}` : 'bg-navy-800'}`}
                        style={i < lit ? { animationDelay: `${(FLOORS.length - 1 - floor) * 110 + i * 25}ms` } : undefined}
                      />
                    ))}
                  </span>
                  <span className="self-center text-right font-[family-name:var(--font-display)] text-[20px] font-semibold tabular-nums">{n}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* The ground: requests that never became work */}
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 bg-navy-800 px-6 py-4 text-[14px]">
        <span className="text-navy-200">Never got built</span>
        {FELL_THROUGH.map((s) => (
          <Link key={s} href={`/admin/bookings?status=${s}`} className="text-navy-50 hover:underline focus-visible:outline-white">
            {bookingStatusLabel(s)} <span className="font-semibold tabular-nums text-white">{count(s)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
