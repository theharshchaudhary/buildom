import { GATEWAY_DEFS, type Gateway, type OnlineStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Banner, Empty, FilterTabs, OnlinePill, PageHeader, Pagination, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime, npr, phone } from '@/lib/format';
import { getContent, getStaff } from '@/lib/staff';
import type { Paged } from '@/lib/types';
import { settleOnline } from '../actions';

export const metadata: Metadata = { title: 'In-app payments' };

interface Row {
  id: string;
  gateway: Gateway;
  test: boolean;
  amount: number;
  status: OnlineStatus;
  reference: string | null;
  /** Paid when nothing was left to pay. */
  surplus: boolean;
  createdAt: string;
  refundDue: boolean;
  user: { id: string; fullName: string; phone: string };
  milestone: { title: string } | null;
  booking: { id: string; job: { title: string }; worker: { user: { id: string; fullName: string } } } | null;
  order: { id: string; shop: { id: string; name: string } } | null;
}
const SHOW = [
  { value: undefined, label: 'All' },
  { value: 'refunds', label: 'Refunds to make' },
  { value: 'PAID', label: 'Paid' },
  { value: 'STARTED', label: 'Not finished' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REFUNDED', label: 'Refunded' },
];

export default async function OnlinePaymentsPage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  const sp = await searchParams;
  const show = SHOW.find((s) => s.value === sp.show)?.value;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const [data, { can }, { gateways }] = await Promise.all([
    api<Paged<Row> & { refunds: { count: number; amount: number } }>('GET', '/admin/online-payments', { query: { show, page, pageSize } }),
    getStaff(),
    getContent(),
  ]);

  return (
    <>
      <PageHeader title="In-app payments" description="Paid through eSewa or Khalti. The money lands in your merchant account; you pass it on under Settlements." />
      {gateways.length === 0 ? (
        <div className="mb-4">
          <Banner tone="info">
            Paying inside the app is off.{' '}
            {can('integrations') ? (
              <Link href="/admin/settings/gateways" className="font-semibold underline">
                Set up a payment gateway
              </Link>
            ) : (
              'An administrator can turn it on under Payment gateways.'
            )}
          </Banner>
        </div>
      ) : null}
      {data.refunds.count ? (
        <div className="mb-4">
          <Banner tone="bad">
            {data.refunds.count} {data.refunds.count === 1 ? 'payment needs' : 'payments need'} a refund, {npr(data.refunds.amount)} in all. Send the money back from your eSewa or Khalti merchant account, then mark it here.
          </Banner>
        </div>
      ) : null}
      <FilterTabs current={show} items={SHOW.map((s) => ({ ...s, href: s.value ? `/admin/payments/online?show=${s.value}` : '/admin/payments/online', count: s.value === 'refunds' ? data.refunds.count : s.value === show ? data.total : undefined }))} />
      <Sheet>
        {data.items.length === 0 ? (
          <Empty>{show === 'refunds' ? 'No refunds to make.' : 'No payments in this list.'}</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {data.items.map((p) => {
              const other = p.booking?.worker.user.fullName ?? p.order?.shop.name;
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[15px]">
                  <div className="min-w-60 flex-1">
                    <p>
                      <Link href={p.booking ? `/admin/bookings/${p.booking.id}` : `/admin/orders/${p.order?.id}`} className="font-semibold text-navy-700 hover:underline">
                        {p.booking?.job.title ?? `Order ${p.order?.id.slice(-6).toUpperCase()}`}
                      </Link>
                      {p.milestone ? `, ${p.milestone.title}` : ''}
                    </p>
                    <p className="text-[14px] text-ink-muted">
                      {p.user.fullName}, {phone(p.user.phone)}, to {other}
                    </p>
                    <p className="text-[14px] text-ink-muted">
                      {GATEWAY_DEFS[p.gateway].label}, {dateTime(p.createdAt)}
                      {p.reference ? `, reference ${p.reference}` : ''}
                    </p>
                    {p.surplus ? <p className="text-[14px] text-ink-muted">Paid when nothing was left to pay.</p> : null}
                  </div>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold tabular-nums">{npr(p.amount)}</span>
                    {p.test ? <Pill>Test money</Pill> : null}
                    {p.refundDue ? <Pill tone="hivis">Refund to make</Pill> : <OnlinePill status={p.status} />}
                  </span>
                  {p.refundDue && can('money.manage') ? (
                    <ActionForm action={settleOnline} className="flex w-full flex-wrap gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      <input name="reference" aria-label="Reference" placeholder="Reference (optional)" maxLength={120} className={`${input} w-48 sm:flex-none`} />
                      <Submit className={btn.secondary} name="do" value="refunded" ask={`Have you sent ${npr(p.amount)} back to ${p.user.fullName}? They will be told.`}>
                        I sent it back
                      </Submit>
                      {p.surplus ? null : (
                        <Submit className={btn.quiet} name="do" value="released" ask={`Pay this to ${other} instead of refunding it? Only record this after sending them ${npr(p.amount)}.`}>
                          I paid it to {other}
                        </Submit>
                      )}
                    </ActionForm>
                  ) : null}
                  {p.status === 'STARTED' || p.status === 'FAILED' ? (
                    <ActionForm action={settleOnline} className="w-full sm:w-auto">
                      <input type="hidden" name="id" value={p.id} />
                      <Submit className={btn.quiet} name="do" value="check" pendingLabel="Asking…">
                        Check with {GATEWAY_DEFS[p.gateway].label}
                      </Submit>
                    </ActionForm>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(n) => `/admin/payments/online?${show ? `show=${show}&` : ''}page=${n}`} />
      </Sheet>
    </>
  );
}
