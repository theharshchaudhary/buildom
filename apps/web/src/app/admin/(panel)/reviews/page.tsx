import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Empty, FilterTabs, PageHeader, Pagination, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import type { Paged } from '@/lib/types';
import { setReviewHidden } from './actions';

export const metadata: Metadata = { title: 'Reviews' };

interface ReviewRow {
  id: string;
  overall: number;
  comment: string | null;
  hidden: boolean;
  createdAt: string;
  author: { id: string; fullName: string };
  booking: { id: string; job: { title: string }; worker: { user: { id: string; fullName: string } } };
}
const SHOW = [
  { value: 'visible', label: 'Visible' },
  { value: 'low', label: 'Below 3 stars' },
  { value: 'hidden', label: 'Hidden' },
] as const;

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  const sp = await searchParams;
  const show = SHOW.find((s) => s.value === sp.show)?.value ?? 'visible';
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 20;
  const [data, me] = await Promise.all([api<Paged<ReviewRow>>('GET', '/admin/reviews', { query: { show, page, pageSize } }), api<{ role: string }>('GET', '/me')]);
  return (
    <>
      <PageHeader title="Reviews" description="Only customers with a completed booking can leave one. Hiding a fake or abusive review also takes it out of the worker's rating." />
      <FilterTabs current={show} items={SHOW.map((s) => ({ ...s, href: `/admin/reviews?show=${s.value}`, count: s.value === show ? data.total : undefined }))} />
      {data.items.length === 0 ? (
        <Sheet>
          <Empty>No reviews in this list.</Empty>
        </Sheet>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.items.map((r) => (
            <li key={r.id}>
              <Sheet className="flex h-full flex-col">
                <div className="flex-1 space-y-2 p-5 text-[15px]">
                  <p className="flex items-center justify-between gap-3">
                    <Link href={`/admin/users/${r.booking.worker.user.id}`} className="font-semibold text-navy-700 hover:underline">
                      {r.booking.worker.user.fullName}
                    </Link>
                    <Pill tone={r.overall >= 4 ? 'ok' : r.overall >= 3 ? 'warn' : 'bad'}>{r.overall.toFixed(1)} out of 5</Pill>
                  </p>
                  <p>{r.comment ?? <span className="text-ink-muted">No comment, stars only.</span>}</p>
                  <p className="text-[14px] text-ink-muted">
                    From{' '}
                    <Link href={`/admin/users/${r.author.id}`} className="hover:underline">
                      {r.author.fullName}
                    </Link>{' '}
                    for{' '}
                    <Link href={`/admin/bookings/${r.booking.id}`} className="text-navy-700 hover:underline">
                      {r.booking.job.title}
                    </Link>
                    , {ago(r.createdAt)}
                  </p>
                </div>
                {me.role === 'ADMIN' ? (
                  <ActionForm action={setReviewHidden} className="flex flex-wrap gap-2 border-t border-rule px-5 py-3">
                    <input type="hidden" name="id" value={r.id} />
                    {r.hidden ? (
                      <Submit className={btn.secondary} name="do" value="show">
                        Show again
                      </Submit>
                    ) : (
                      <>
                        <input name="reason" aria-label="Reason for hiding" placeholder="Reason for hiding" className={`${input} min-w-40 flex-1`} />
                        <Submit className={btn.danger} name="do" value="hide">
                          Hide
                        </Submit>
                      </>
                    )}
                  </ActionForm>
                ) : null}
              </Sheet>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => `/admin/reviews?show=${show}&page=${p}`} />
    </>
  );
}
