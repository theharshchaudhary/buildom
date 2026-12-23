import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Empty, FilterTabs, PageHeader, Pagination, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import { getStaff } from '@/lib/staff';
import type { Paged } from '@/lib/types';
import { setReviewHidden } from './actions';

export const metadata: Metadata = { title: 'Reviews' };

interface ReviewRow {
  id: string;
  stars: number;
  comment: string | null;
  hidden: boolean;
  createdAt: string;
  author: { id: string; fullName: string };
  about: { name: string; href: string };
  work: { name: string; href: string };
}
type Common = Omit<ReviewRow, 'stars' | 'about' | 'work'>;
type WorkerReview = Common & { overall: number; booking: { id: string; job: { title: string }; worker: { user: { id: string; fullName: string } } } };
type ShopReview = Common & { rating: number; orderId: string; shop: { id: string; name: string } };

const load = async (shops: boolean, query: { show: string; page: number; pageSize: number }): Promise<Paged<ReviewRow>> => {
  if (shops) {
    const d = await api<Paged<ShopReview>>('GET', '/admin/shop-reviews', { query });
    return { total: d.total, items: d.items.map((r) => ({ ...r, stars: r.rating, about: { name: r.shop.name, href: `/admin/shops/${r.shop.id}` }, work: { name: `order ${r.orderId.slice(-6).toUpperCase()}`, href: `/admin/orders/${r.orderId}` } })) };
  }
  const d = await api<Paged<WorkerReview>>('GET', '/admin/reviews', { query });
  return {
    total: d.total,
    items: d.items.map((r) => ({ ...r, stars: r.overall, about: { name: r.booking.worker.user.fullName, href: `/admin/users/${r.booking.worker.user.id}` }, work: { name: r.booking.job.title, href: `/admin/bookings/${r.booking.id}` } })),
  };
};
const SHOW = [
  { value: 'visible', label: 'Visible' },
  { value: 'low', label: 'Below 3 stars' },
  { value: 'hidden', label: 'Hidden' },
] as const;

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ of?: string; show?: string; page?: string }> }) {
  const sp = await searchParams;
  const show = SHOW.find((s) => s.value === sp.show)?.value ?? 'visible';
  const shops = sp.of === 'shops';
  const href = (o: { shops?: boolean; show?: string; page?: number }) => `/admin/reviews?of=${(o.shops ?? shops) ? 'shops' : 'workers'}&show=${o.show ?? show}${o.page ? `&page=${o.page}` : ''}`;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 20;
  const [data, { can }] = await Promise.all([load(shops, { show, page, pageSize }), getStaff()]);
  return (
    <>
      <PageHeader title="Reviews" description="Only people with a completed booking or a delivered order can leave one. Hiding a fake or abusive review also takes it out of the rating." />
      <FilterTabs
        current={shops ? 'shops' : 'workers'}
        items={[
          { value: 'workers', label: 'Workers', href: href({ shops: false }) },
          { value: 'shops', label: 'Shops', href: href({ shops: true }) },
        ]}
      />
      <FilterTabs current={show} items={SHOW.map((s) => ({ ...s, href: href({ show: s.value }), count: s.value === show ? data.total : undefined }))} />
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
                    <Link href={r.about.href} className="font-semibold text-navy-700 hover:underline">
                      {r.about.name}
                    </Link>
                    <Pill tone={r.stars >= 4 ? 'ok' : r.stars >= 3 ? 'warn' : 'bad'}>{r.stars.toFixed(1)} out of 5</Pill>
                  </p>
                  <p>{r.comment ?? <span className="text-ink-muted">No comment, stars only.</span>}</p>
                  <p className="text-[14px] text-ink-muted">
                    From{' '}
                    <Link href={`/admin/users/${r.author.id}`} className="hover:underline">
                      {r.author.fullName}
                    </Link>{' '}
                    for{' '}
                    <Link href={r.work.href} className="text-navy-700 hover:underline">
                      {r.work.name}
                    </Link>
                    , {ago(r.createdAt)}
                  </p>
                </div>
                {can('reviews') ? (
                  <ActionForm action={setReviewHidden} className="flex flex-wrap gap-2 border-t border-rule px-5 py-3">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="of" value={shops ? 'shop-reviews' : 'reviews'} />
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
      <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => href({ page: p })} />
    </>
  );
}
