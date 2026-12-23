import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Messages, type Thread } from '@/components/Messages';
import { BookingPill, LevelPill, PaymentPill, Pill, Sheet, bookingStatusLabel, btn, textarea } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { dateTime, npr, phone } from '@/lib/format';
import { getStaff, listNames } from '@/lib/staff';
import type { BookingDetail } from '@/lib/types';
import { bookingAction } from '../actions';

export const metadata: Metadata = { title: 'Booking' };

const ACTION_LABEL: Record<string, { label: string; kind: keyof typeof btn }> = {
  RESOLVE_COMPLETED: { label: 'Resolve: work was completed', kind: 'primary' },
  RESOLVE_CANCELLED: { label: 'Resolve: cancel the booking', kind: 'danger' },
  CANCEL: { label: 'Cancel booking', kind: 'danger' },
};

const EVENT_LABEL: Record<string, string> = {
  CREATE: 'Booking requested',
  ACCEPT: 'Provider accepted',
  REJECT: 'Provider declined',
  START: 'Work started',
  COMPLETE: 'Marked complete',
  CANCEL: 'Cancelled',
  EXPIRE: 'Expired: provider did not reply',
  DISPUTE: 'Problem reported',
  RESOLVE_COMPLETED: 'Dispute resolved as completed',
  RESOLVE_CANCELLED: 'Dispute resolved as cancelled',
};
const ACTOR_LABEL: Record<string, string> = { CUSTOMER: 'customer', WORKER: 'worker', ADMIN: 'staff', SYSTEM: 'system' };

const PAY_LABEL = { FIXED: 'Whole job', HOURLY: 'By the hour', HALF_DAY: 'Half day', FULL_DAY: 'Full day' };

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ messages?: string }> }) {
  const { id } = await params;
  // Reading private messages is logged, so staff open them on purpose.
  const thread = (await searchParams).messages ? await api<Thread>('GET', `/bookings/${id}/messages`) : null;
  const [nameOf, { can }] = await Promise.all([listNames(), getStaff()]);
  let b: BookingDetail;
  try {
    b = await api<BookingDetail>('GET', `/admin/bookings/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const actions = can('work.act') ? b.availableActions.filter((a) => a in ACTION_LABEL) : [];

  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/bookings" className="font-semibold text-navy-700 hover:underline">
          Bookings
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">{b.job.title}</h1>
        <BookingPill status={b.status} />
        {b.isEmergency ? <Pill tone="bad">Emergency</Pill> : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Sheet title="The job">
            <div className="space-y-3 px-5 py-4 text-[15px]">
              <p className="whitespace-pre-line">{b.job.description}</p>
              <Link href={`/admin/jobs/${b.job.id}`} className="inline-block text-[14px] font-semibold text-navy-700 hover:underline">
                See the job and its quotes
              </Link>
              <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2">
                <dt className="text-ink-muted">Service</dt>
                <dd>
                  {b.job.category.nameEn} <span className="text-ink-muted">({b.job.category.nameNe})</span>
                </dd>
                <dt className="text-ink-muted">Where</dt>
                <dd>{b.job.addressText ?? '—'}</dd>
                <dt className="text-ink-muted">Scheduled</dt>
                <dd>{dateTime(b.scheduledAt)}</dd>
                <dt className="text-ink-muted">Agreed price</dt>
                <dd className="tabular-nums">
                  {npr(b.agreedAmount)}
                  {b.emergencyFee ? ` (includes ${npr(b.emergencyFee)} emergency charge)` : ''}
                </dd>
                {b.discount ? (
                  <>
                    <dt className="text-ink-muted">Discount</dt>
                    <dd className="tabular-nums">
                      {npr(b.discount)}, paid by the business. The customer pays {npr((b.agreedAmount ?? 0) - b.discount)}.
                    </dd>
                  </>
                ) : null}
                <dt className="text-ink-muted">Charged</dt>
                <dd>{b.pricingModel === 'HOURLY' ? `By the hour, ${b.hours} hours` : PAY_LABEL[b.pricingModel]}</dd>
                <dt className="text-ink-muted">Review</dt>
                <dd>{b.review ? `${b.review.overall.toFixed(1)} out of 5` : 'None'}</dd>
              </dl>
            </div>
          </Sheet>

          {b.milestones.length ? (
            <Sheet title="Paid in stages" aside={<Pill tone={b.planStatus === 'ACCEPTED' ? 'ok' : 'warn'}>{b.planStatus === 'ACCEPTED' ? 'Agreed' : b.planStatus === 'DECLINED' ? 'Turned down' : 'Waiting for the customer'}</Pill>}>
              <ol className="divide-y divide-rule">
                {b.milestones.map((m, i) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[15px]">
                    <span>
                      {i + 1}. {m.title}
                      <span className="block text-[14px] text-ink-muted">
                        {npr(m.amount)}
                        {m.doneAt ? `, finished ${dateTime(m.doneAt)}` : ''}
                      </span>
                    </span>
                    <Pill tone={m.paid >= m.amount ? 'ok' : m.doneAt ? 'warn' : 'neutral'}>{m.paid >= m.amount ? 'Paid' : m.doneAt ? 'Waiting for payment' : 'Not finished'}</Pill>
                  </li>
                ))}
              </ol>
            </Sheet>
          ) : null}

          <Sheet title="Payments">
            {b.payments.length === 0 ? (
              <p className="px-5 py-4 text-[15px] text-ink-muted">Nobody has recorded a payment.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {b.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-[15px]">
                    <span>
                      <span className="font-semibold tabular-nums">{npr(p.amount)}</span>{' '}
                      <span className="text-ink-muted">
                        {[nameOf('PAYMENT_METHOD', p.method) + (p.online ? ' in the app' : ''), b.milestones.find((m) => m.id === p.milestoneId)?.title, p.reference, dateTime(p.createdAt)].filter(Boolean).join(', ')}
                      </span>
                    </span>
                    {p.refund ? <Pill tone={p.refund === 'DUE' ? 'hivis' : 'neutral'}>{p.refund === 'DUE' ? 'Refund to make' : 'Refunded'}</Pill> : <PaymentPill status={p.status} />}
                  </li>
                ))}
              </ul>
            )}
            {b.commissionAmount ? (
              <p className="border-t border-rule px-5 py-3 text-[14px] text-ink-muted">
                Buildom commission: {npr(b.commissionAmount)}, {b.commissionPaidAt ? 'paid' : 'not paid yet'}
              </p>
            ) : null}
          </Sheet>

          <div className="grid gap-6 sm:grid-cols-2">
            <Sheet title="Customer">
              <div className="px-5 py-4 text-[15px]">
                <Link href={`/admin/users/${b.customer.id}`} className="font-semibold text-navy-700 hover:underline">
                  {b.customer.fullName}
                </Link>
                <p className="tabular-nums text-ink-muted">{phone(b.customer.phone)}</p>
              </div>
            </Sheet>
            <Sheet title="Worker">
              <div className="space-y-1 px-5 py-4 text-[15px]">
                <Link href={`/admin/users/${b.worker.userId}`} className="font-semibold text-navy-700 hover:underline">
                  {b.worker.user.fullName}
                </Link>
                <p className="tabular-nums text-ink-muted">{phone(b.worker.user.phone)}</p>
                <LevelPill level={b.worker.verificationLevel} />
              </div>
            </Sheet>
          </div>
        </div>

        <div className="space-y-6">
          {can('messages.read') ? <Messages thread={thread} href={`/admin/bookings/${b.id}?messages=1`} between="the customer and worker" /> : null}
          {actions.length ? (
            <Sheet title={b.status === 'DISPUTED' ? 'Settle the dispute' : 'Staff actions'}>
              <ActionForm action={bookingAction} className="space-y-3 p-5">
                <input type="hidden" name="bookingId" value={b.id} />
                {b.status === 'DISPUTED' ? (
                  <p className="text-[14px] text-ink-muted">
                    Check the complaint and talk to both sides first. If the customer paid in the app and you cancel, the refund shows up under In-app payments.
                  </p>
                ) : null}
                <label className="block">
                  <span className="mb-1.5 block text-[14px] font-semibold">Reason</span>
                  <textarea name="reason" rows={3} className={textarea} placeholder="What was decided and why" />
                </label>
                <div className="flex flex-col gap-2">
                  {actions.map((a) => (
                    <Submit key={a} className={btn[ACTION_LABEL[a].kind]} name="action" value={a}>
                      {ACTION_LABEL[a].label}
                    </Submit>
                  ))}
                </div>
              </ActionForm>
            </Sheet>
          ) : null}

          <Sheet title="Timeline">
            <ol className="relative px-5 py-4">
              {b.events.map((e, i) => (
                <li key={e.id} className="relative pb-4 pl-6 last:pb-0">
                  {i < b.events.length - 1 ? <span className="absolute top-3 left-[5px] h-full w-px bg-rule" aria-hidden /> : null}
                  <span className={`absolute top-1.5 left-0 size-[11px] rounded-full border-2 ${i === b.events.length - 1 ? 'border-navy-700 bg-navy-700' : 'border-navy-300 bg-white'}`} aria-hidden />
                  <p className="text-[15px] font-semibold">{EVENT_LABEL[e.action] ?? bookingStatusLabel(e.toStatus)}</p>
                  <p className="text-[13px] text-ink-muted">
                    {dateTime(e.createdAt)}, by {ACTOR_LABEL[e.actorRole] ?? e.actorRole.toLowerCase()}
                  </p>
                  {e.note ? <p className="mt-1 text-[14px] text-ink">“{e.note}”</p> : null}
                </li>
              ))}
            </ol>
          </Sheet>
        </div>
      </div>
    </>
  );
}
