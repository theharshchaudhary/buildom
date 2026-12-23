import type { BookingStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookingPill, JobPill, LevelPill, Pill, Sheet, budget } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { ago, date, npr, phone, sentence } from '@/lib/format';
import type { JobStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Job' };

interface JobDetail {
  id: string;
  title: string;
  description: string;
  status: JobStatus;
  addressText: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  preferredDate: string | null;
  createdAt: string;
  category: { nameEn: string; nameNe: string };
  customer: { id: string; fullName: string; phone: string };
  attachmentUrls: string[];
  quotes: {
    id: string;
    amount: number;
    message: string | null;
    status: string;
    createdAt: string;
    worker: { verificationLevel: number; ratingAvg: number; ratingCount: number; user: { id: string; fullName: string } };
  }[];
  bookings: { id: string; status: BookingStatus; createdAt: string; worker: { user: { fullName: string } } }[];
}

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let j: JobDetail;
  try {
    j = await api<JobDetail>('GET', `/admin/jobs/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/jobs" className="font-semibold text-navy-700 hover:underline">
          Jobs
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">{j.title}</h1>
        <JobPill status={j.status} />
      </header>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <Sheet title="What the customer needs">
            <div className="space-y-4 px-5 py-4 text-[15px]">
              <p className="whitespace-pre-line">{j.description}</p>
              {j.attachmentUrls.length ? (
                <ul className="flex flex-wrap gap-2">
                  {j.attachmentUrls.map((u, i) => (
                    <li key={u}>
                      <a href={`/admin${u}`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/admin${u}`} alt={`Photo ${i + 1} from the customer`} className="h-28 rounded-md object-cover" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2">
                <dt className="text-ink-muted">Service</dt>
                <dd>
                  {j.category.nameEn} <span className="text-ink-muted">({j.category.nameNe})</span>
                </dd>
                <dt className="text-ink-muted">Where</dt>
                <dd>{j.addressText ?? '—'}</dd>
                <dt className="text-ink-muted">Preferred day</dt>
                <dd>{j.preferredDate ? date(j.preferredDate) : 'Any day'}</dd>
                <dt className="text-ink-muted">Budget</dt>
                <dd className="tabular-nums">{budget(j)}</dd>
              </dl>
            </div>
          </Sheet>
          <Sheet title={`Quotes (${j.quotes.length})`}>
            {j.quotes.length === 0 ? (
              <p className="px-5 py-5 text-ink-muted">No worker has sent a price yet.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {j.quotes.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/users/${q.worker.user.id}`} className="font-semibold text-navy-700 hover:underline">
                          {q.worker.user.fullName}
                        </Link>
                        <LevelPill level={q.worker.verificationLevel} />
                        <span className="text-[14px] text-ink-muted">{q.worker.ratingCount ? `${q.worker.ratingAvg.toFixed(1)} from ${q.worker.ratingCount} reviews` : 'No reviews yet'}</span>
                      </p>
                      {q.message ? <p className="mt-1 text-[15px] text-ink-muted">{q.message}</p> : null}
                    </div>
                    <div className="text-right">
                      <p className="text-[17px] font-semibold tabular-nums">{npr(q.amount)}</p>
                      <Pill tone={q.status === 'ACCEPTED' ? 'ok' : q.status === 'SUBMITTED' ? 'warn' : 'neutral'}>{q.status === 'SUBMITTED' ? 'Waiting' : sentence(q.status)}</Pill>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        </div>
        <div className="space-y-4">
          <Sheet title="Customer">
            <div className="px-5 py-4 text-[15px]">
              <Link href={`/admin/users/${j.customer.id}`} className="font-semibold text-navy-700 hover:underline">
                {j.customer.fullName}
              </Link>
              <p className="tabular-nums text-ink-muted">{phone(j.customer.phone)}</p>
              <p className="mt-1 text-ink-muted">Posted {ago(j.createdAt)}</p>
            </div>
          </Sheet>
          <Sheet title="Bookings from this job">
            {j.bookings.length === 0 ? (
              <p className="px-5 py-5 text-ink-muted">Not booked yet.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {j.bookings.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-3 text-[15px]">
                    <Link href={`/admin/bookings/${b.id}`} className="font-semibold text-navy-700 hover:underline">
                      {b.worker.user.fullName}
                    </Link>
                    <BookingPill status={b.status} />
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        </div>
      </div>
    </>
  );
}
