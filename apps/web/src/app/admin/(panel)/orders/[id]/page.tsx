import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Messages, type Thread } from '@/components/Messages';
import { OnlinePill, OrderPill, Pill, Sheet, td, th } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { dateTime, npr, phone } from '@/lib/format';
import { getStaff, listNames } from '@/lib/staff';
import type { OrderDetail } from '@/lib/types';

export const metadata: Metadata = { title: 'Material order' };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ messages?: string }> }) {
  const { id } = await params;
  const [nameOf, { can }] = await Promise.all([listNames(), getStaff()]);
  let o: OrderDetail;
  try {
    o = await api<OrderDetail>('GET', `/admin/orders/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const thread = (await searchParams).messages ? await api<Thread>('GET', `/orders/${id}/messages`) : null;
  const details: [string, React.ReactNode][] = [
    ['Buyer', <Link key="b" href={`/admin/users/${o.buyer.id}`} className="font-semibold text-navy-700 hover:underline">{o.buyer.fullName}</Link>],
    ['Buyer mobile', phone(o.buyer.phone)],
    ['Shop', <Link key="s" href={`/admin/shops/${o.shop.id}`} className="font-semibold text-navy-700 hover:underline">{o.shop.name}</Link>],
    ['Shop mobile', phone(o.shop.user.phone)],
    ['Deliver to', o.addressText ?? '—'],
    ['Project', o.project?.name ?? '—'],
    ['Note', o.note ?? '—'],
    ['Ordered', dateTime(o.createdAt)],
    ['Accepted', dateTime(o.acceptedAt)],
    ['Delivered', dateTime(o.deliveredAt)],
    ['Paid', o.paidAt ? `${dateTime(o.paidAt)}${o.paidMethod ? `, ${nameOf('PAYMENT_METHOD', o.paidMethod)}` : ''}` : 'Not yet'],
    ['Buildom commission', o.commissionAmount ? `${npr(o.commissionAmount)}, ${o.commissionPaidAt ? 'paid' : 'not paid yet'}` : 'None'],
    ['Rating', o.review ? `${o.review.rating} out of 5${o.review.comment ? `. ${o.review.comment}` : ''}` : 'None'],
  ];
  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/orders" className="font-semibold text-navy-700 hover:underline">
          Material orders
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">Order {o.id.slice(-6).toUpperCase()}</h1>
        <OrderPill status={o.status} />
        {o.paidAt ? <Pill tone="ok">Paid</Pill> : null}
      </header>
      {o.statusReason ? <p className="mb-4 text-[15px]">Reason given: {o.statusReason}</p> : null}
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-6">
          <Sheet title="Materials" className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr>
                  <th className={th}>Item</th>
                  <th className={`${th} text-right`}>Price</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td className={td}>
                      {i.name}
                      <span className="block text-[14px] text-ink-muted">
                        {i.quantity} {i.unit}
                      </span>
                    </td>
                    <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{npr(i.price)}</td>
                    <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{npr(i.price * i.quantity)}</td>
                  </tr>
                ))}
                <tr>
                  <td className={td} colSpan={2}>
                    Delivery
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{npr(o.deliveryFee)}</td>
                </tr>
                {o.discount ? (
                  <tr>
                    <td className={td} colSpan={2}>
                      Discount, paid by the business
                    </td>
                    <td className={`${td} text-right tabular-nums`}>−{npr(o.discount)}</td>
                  </tr>
                ) : null}
                <tr className="font-semibold">
                  <td className="px-5 py-3" colSpan={2}>
                    Total
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap tabular-nums">{npr(o.total)}</td>
                </tr>
              </tbody>
            </table>
          </Sheet>
          {o.online.length ? (
            <Sheet title="Paid in the app">
              <ul className="divide-y divide-rule">
                {o.online.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[15px]">
                    <span>
                      <span className="font-semibold tabular-nums">{npr(p.amount)}</span>{' '}
                      <span className="text-ink-muted">{[nameOf('PAYMENT_METHOD', p.gateway), p.reference, dateTime(p.createdAt)].filter(Boolean).join(', ')}</span>
                    </span>
                    <OnlinePill status={p.status} />
                  </li>
                ))}
              </ul>
              {o.refundDue ? (
                <p className="border-t border-rule px-5 py-3 text-[15px]">
                  The buyer is owed a refund. <Link href="/admin/payments/online?show=refunds" className="font-semibold text-navy-700 hover:underline">See refunds to make</Link>
                </p>
              ) : null}
            </Sheet>
          ) : null}
          {can('messages.read') ? <Messages thread={thread} href={`/admin/orders/${o.id}?messages=1`} between="the buyer and the shop" /> : null}
        </div>
        <Sheet title="Details" className="self-start">
          <dl className="divide-y divide-rule text-[15px]">
            {details.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 px-5 py-2.5">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Sheet>
      </div>
    </>
  );
}
