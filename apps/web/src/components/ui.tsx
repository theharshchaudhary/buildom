import type { BookingStatus, ComplaintStatus, OnlineStatus, OrderStatus, ShopStatus } from '@buildom/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { AccountStatus, JobStatus, PaymentStatus, VerificationStatus } from '@/lib/types';
import { npr, sentence } from '@/lib/format';

// ---------- buttons (class strings, so links and buttons can share them) ----------

const base =
  'inline-flex items-center justify-center gap-2 rounded-md px-4 h-10 text-[15px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
export const btn = {
  primary: `${base} bg-navy-700 text-white hover:bg-navy-800`,
  secondary: `${base} bg-white text-navy-700 border border-rule hover:bg-concrete`,
  danger: `${base} bg-white text-bad border border-bad/30 hover:bg-bad-soft`,
  quiet: `${base} text-navy-700 hover:bg-navy-50 px-3`,
};

export const input =
  'h-10 w-full rounded-md border border-rule bg-white px-3 text-[15px] text-ink placeholder:text-ink-subtle focus:border-navy-500 focus:outline-none focus-visible:outline-2';
export const textarea =
  'w-full rounded-md border border-rule bg-white px-3 py-2 text-[15px] text-ink placeholder:text-ink-subtle focus:border-navy-500 focus:outline-none';

// ---------- page furniture ----------

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-[26px] font-semibold leading-tight">{title}</h1>
        {description ? <p className="mt-1 text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </header>
  );
}

/** White sheet for content. Headings inside are optional; not every block needs one. */
export function Sheet({ children, className = '', title, aside }: { children: ReactNode; className?: string; title?: string; aside?: ReactNode }) {
  return (
    <section className={`relative rounded-xl border border-rule bg-white shadow-sm ${className}`}>
      {title ? (
        <div className="flex items-center justify-between border-b border-rule px-5 py-3">
          <h2 className="text-[16px] font-semibold">{title}</h2>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Banner({ tone, children }: { tone: 'ok' | 'bad' | 'info'; children: ReactNode }) {
  const styles = {
    ok: 'border-ok/30 bg-ok-soft text-ok',
    bad: 'border-bad/30 bg-bad-soft text-bad',
    info: 'border-navy-200 bg-navy-50 text-navy-800',
  }[tone];
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-md border px-4 py-3 text-[15px] ${styles}`}>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-5 py-12 text-center text-ink-muted">{children}</div>;
}

// ---------- status pills ----------

type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'navy' | 'hivis';
const toneClass: Record<Tone, string> = {
  neutral: 'bg-concrete text-ink-muted',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  navy: 'bg-navy-50 text-navy-700',
  hivis: 'bg-hivis-soft text-hivis-ink',
};

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${toneClass[tone]}`}>
      {children}
    </span>
  );
}

const bookingTone: Record<BookingStatus, Tone> = {
  REQUESTED: 'warn',
  CONFIRMED: 'navy',
  IN_PROGRESS: 'hivis',
  COMPLETED: 'ok',
  REJECTED: 'neutral',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
  DISPUTED: 'bad',
};
const bookingLabel: Record<BookingStatus, string> = {
  REQUESTED: 'Waiting for provider',
  CONFIRMED: 'Confirmed',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  REJECTED: 'Declined by provider',
  EXPIRED: 'Provider never replied',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Disputed',
};
export const BookingPill = ({ status }: { status: BookingStatus }) => <Pill tone={bookingTone[status]}>{bookingLabel[status]}</Pill>;
export const bookingStatusLabel = (s: BookingStatus) => bookingLabel[s];

const jobMeta: Record<JobStatus, [string, Tone]> = {
  OPEN: ['Getting quotes', 'hivis'],
  BOOKED: ['Booked', 'navy'],
  CLOSED: ['Done', 'ok'],
  CANCELLED: ['Cancelled', 'neutral'],
};
export const jobStatusLabel = (s: JobStatus) => jobMeta[s][0];
export const JobPill = ({ status }: { status: JobStatus }) => <Pill tone={jobMeta[status][1]}>{jobMeta[status][0]}</Pill>;
export const budget = (j: { budgetMin: number | null; budgetMax: number | null }) =>
  j.budgetMin && j.budgetMax && j.budgetMin !== j.budgetMax ? `${npr(j.budgetMin)} to ${npr(j.budgetMax)}` : npr(j.budgetMax ?? j.budgetMin);

const shopMeta: Record<ShopStatus, [string, Tone]> = {
  DRAFT: ['Not filled in', 'neutral'],
  PENDING: ['Waiting for check', 'hivis'],
  APPROVED: ['Approved', 'ok'],
  REJECTED: ['Rejected', 'bad'],
};
export const ShopPill = ({ status }: { status: ShopStatus }) => <Pill tone={shopMeta[status][1]}>{shopMeta[status][0]}</Pill>;

const orderMeta: Record<OrderStatus, [string, Tone]> = {
  PLACED: ['Waiting for shop', 'warn'],
  ACCEPTED: ['Accepted', 'navy'],
  ON_THE_WAY: ['On the way', 'hivis'],
  DELIVERED: ['Delivered', 'ok'],
  REJECTED: ['Declined by shop', 'neutral'],
  CANCELLED: ['Cancelled', 'neutral'],
};
export const OrderPill = ({ status }: { status: OrderStatus }) => <Pill tone={orderMeta[status][1]}>{orderMeta[status][0]}</Pill>;
export const orderStatusLabel = (s: OrderStatus) => orderMeta[s][0];

const verificationTone: Record<VerificationStatus, Tone> = {
  NOT_SUBMITTED: 'neutral',
  PENDING: 'hivis',
  NEEDS_INFO: 'warn',
  APPROVED: 'ok',
  REJECTED: 'bad',
};
const verificationLabel: Record<VerificationStatus, string> = {
  NOT_SUBMITTED: 'Not submitted',
  PENDING: 'Waiting for review',
  NEEDS_INFO: 'Asked for more info',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};
export const VerificationPill = ({ status }: { status: VerificationStatus }) => (
  <Pill tone={verificationTone[status]}>{verificationLabel[status]}</Pill>
);

export const LEVEL_NAMES: Record<number, string> = {
  1: 'Registered',
  2: 'ID verified',
  3: 'Skill verified',
  4: 'Buildom Trusted',
};
export const LevelPill = ({ level }: { level: number }) => (
  <span title={`Verification level ${level}`}>
    <Pill tone={level >= 4 ? 'hivis' : level >= 2 ? 'navy' : 'neutral'}>{LEVEL_NAMES[level]}</Pill>
  </span>
);

const accountTone: Record<AccountStatus, Tone> = { ACTIVE: 'ok', SUSPENDED: 'bad', RESTRICTED: 'warn' };
export const AccountPill = ({ status }: { status: AccountStatus }) => <Pill tone={accountTone[status]}>{sentence(status)}</Pill>;

const paymentMeta: Record<PaymentStatus, [string, Tone]> = {
  PENDING: ['Waiting for worker', 'warn'],
  CONFIRMED: ['Received', 'ok'],
  REJECTED: ['Worker says no', 'bad'],
};
export const PaymentPill = ({ status }: { status: PaymentStatus }) => <Pill tone={paymentMeta[status][1]}>{paymentMeta[status][0]}</Pill>;

const onlineMeta: Record<OnlineStatus, [string, Tone]> = {
  STARTED: ['Not finished', 'neutral'],
  PAID: ['Paid', 'ok'],
  FAILED: ['Failed', 'bad'],
  REFUNDED: ['Refunded', 'navy'],
};
export const OnlinePill = ({ status }: { status: OnlineStatus }) => <Pill tone={onlineMeta[status][1]}>{onlineMeta[status][0]}</Pill>;

/** A row of plain figures above a list. */
export function Figures({ items }: { items: [string, string][] }) {
  return (
    <dl className={`mb-4 grid grid-cols-2 gap-3 sm:gap-4 ${items.length === 4 ? 'xl:grid-cols-4' : 'sm:grid-cols-3'}`}>
      {items.map(([k, v]) => (
        <div key={k} className="rounded-xl border border-rule bg-white p-4 shadow-sm sm:p-5">
          <dt className="text-[15px] text-ink-muted">{k}</dt>
          <dd className="mt-1 font-[family-name:var(--font-display)] text-[20px] font-semibold tabular-nums text-navy-900 sm:text-[24px]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const complaintTone: Record<ComplaintStatus, Tone> = {
  OPEN: 'hivis',
  INVESTIGATING: 'navy',
  ESCALATED: 'bad',
  RESOLVED: 'ok',
  CLOSED: 'neutral',
};
export const ComplaintPill = ({ status }: { status: ComplaintStatus }) => <Pill tone={complaintTone[status]}>{sentence(status)}</Pill>;

// ---------- tables ----------

export const th = 'px-5 py-2.5 text-left text-[13px] font-semibold text-ink-muted bg-concrete/60 border-b border-rule whitespace-nowrap';
export const td = 'px-5 py-3 border-b border-rule align-top';

/** Filter tabs that are plain links, so the URL always says what's shown. */
export function FilterTabs({ items, current }: { items: { label: string; href: string; value: string | undefined; count?: number }[]; current: string | undefined }) {
  return (
    <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-1.5">
      {items.map((i) => {
        const active = i.value === current;
        return (
          <Link
            key={i.label}
            href={i.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-full border px-3.5 py-1 text-[14px] font-medium ${
              active ? 'border-navy-700 bg-navy-700 text-white' : 'border-rule bg-white text-ink-muted hover:text-navy-700'
            }`}
          >
            {i.label}
            {i.count !== undefined ? <span className={active ? 'ml-1.5 text-navy-100' : 'ml-1.5 text-ink-subtle'}>{i.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between px-5 py-3 text-[14px] text-ink-muted">
      <span>
        Page {page} of {pages}, {total} in total
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link className={btn.secondary} href={hrefFor(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className={btn.secondary} href={hrefFor(page + 1)}>
            Next
          </Link>
        ) : null}
      </span>
    </nav>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-[14px] font-semibold text-ink">{label}</span>
      {children}
      {hint ? <span className="block text-[13px] text-ink-muted">{hint}</span> : null}
    </label>
  );
}
