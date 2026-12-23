import { ORDER_STATUSES } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, FilterTabs, OrderPill, PageHeader, Pagination, Sheet, orderStatusLabel, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime, npr } from '@/lib/format';
import type { OrderRow, Paged } from '@/lib/types';

export const metadata: Metadata = { title: 'Material orders' };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; shopId?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = ORDER_STATUSES.find((s) => s === sp.status);
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const data = await api<Paged<OrderRow>>('GET', '/admin/orders', { query: { status, shopId: sp.shopId, page, pageSize } });
  const href = (s: string | undefined, p?: number) => {
    const u = new URLSearchParams();
    if (s) u.set('status', s);
    if (sp.shopId) u.set('shopId', sp.shopId);
    if (p) u.set('page', String(p));
    return `/admin/orders?${u}`;
  };
  return (
    <>
      <PageHeader title="Material orders" description="Orders for building materials. Buyers pay the shop directly, and the shop marks the order as paid." />
      <FilterTabs
        current={status}
        items={[undefined, ...ORDER_STATUSES].map((s) => ({ value: s, label: s ? orderStatusLabel(s) : 'All', href: href(s), count: s === status ? data.total : undefined }))}
      />
      {sp.shopId ? (
        <p className="mb-4 text-[15px]">
          Showing one shop.{' '}
          <Link href="/admin/orders" className="font-semibold text-navy-700 hover:underline">
            Show all shops
          </Link>
        </p>
      ) : null}
      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>No orders here.</Empty>
        ) : (
          <table className="w-full min-w-[720px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>Order</th>
                <th className={th}>Buyer</th>
                <th className={th}>Shop</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.id}>
                  <td className={td}>
                    <Link href={`/admin/orders/${o.id}`} className="font-semibold text-navy-700 hover:underline">
                      {o.id.slice(-6).toUpperCase()}
                    </Link>
                    <span className="block text-[14px] text-ink-muted">{o.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}</span>
                  </td>
                  <td className={td}>
                    <Link href={`/admin/users/${o.buyer.id}`} className="text-navy-700 hover:underline">
                      {o.buyer.fullName}
                    </Link>
                  </td>
                  <td className={td}>
                    <Link href={`/admin/shops/${o.shop.id}`} className="text-navy-700 hover:underline">
                      {o.shop.name}
                    </Link>
                  </td>
                  <td className={td}>
                    <OrderPill status={o.status} />
                    <span className="mt-1 block text-[14px] whitespace-nowrap text-ink-muted">{dateTime(o.createdAt)}</span>
                    {o.statusReason ? <span className="block text-[14px] text-ink-muted">{o.statusReason}</span> : null}
                  </td>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums`}>
                    {npr(o.total)}
                    <span className={`block text-[14px] ${o.paidAt ? 'text-ok' : 'text-ink-muted'}`}>{o.paidAt ? 'Paid' : 'Not paid'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => href(status, p)} />
      </Sheet>
    </>
  );
}
