import { REFERRAL_STATUSES, type ReferralStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Empty, FilterTabs, PageHeader, Pagination, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { date, npr, phone } from '@/lib/format';
import { getStaff } from '@/lib/staff';
import type { Paged } from '@/lib/types';
import { settleReferral } from './actions';

export const metadata: Metadata = { title: 'Invitations' };

interface Person {
  id: string;
  fullName: string;
  phone: string;
}
interface Row {
  id: string;
  status: ReferralStatus;
  reward: number;
  note: string | null;
  createdAt: string;
  earnedAt: string | null;
  referrer: Person;
  friend: Person;
}
const LABEL: Record<ReferralStatus, [string, 'neutral' | 'hivis' | 'ok' | 'bad']> = {
  JOINED: ['Friend signed up', 'neutral'],
  EARNED: ['First job done', 'hivis'],
  PAID: ['Paid', 'ok'],
  REJECTED: ['Turned down', 'bad'],
};

export default async function ReferralsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = REFERRAL_STATUSES.find((s) => s === sp.status);
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const [data, { can }] = await Promise.all([
    api<Paged<Row> & { totals: { due: number; paid: number; joined: number } }>('GET', '/admin/referrals', { query: { status, page, pageSize } }),
    getStaff(),
  ]);
  const person = (p: Person) => (
    <Link href={`/admin/users/${p.id}`} className="font-semibold text-navy-700 hover:underline">
      {p.fullName}
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Invitations"
        description="People who signed up with a friend's code. The reward is owed once the friend finishes a first job or order with someone else. Set the amount under Rules."
      />
      <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {[
          ['Friends who joined', String(data.totals.joined)],
          ['Rewards to pay', npr(data.totals.due)],
          ['Rewards paid', npr(data.totals.paid)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-rule bg-white p-4 shadow-sm sm:p-5">
            <dt className="text-[15px] text-ink-muted">{k}</dt>
            <dd className="mt-1 font-[family-name:var(--font-display)] text-[24px] font-semibold tabular-nums text-navy-900">{v}</dd>
          </div>
        ))}
      </dl>
      <FilterTabs
        current={status}
        items={[undefined, ...REFERRAL_STATUSES].map((s) => ({ value: s, label: s ? LABEL[s][0] : 'All', href: s ? `/admin/referrals?status=${s}` : '/admin/referrals', count: s === status ? data.total : undefined }))}
      />
      <Sheet>
        {data.items.length === 0 ? (
          <Empty>No invitations in this list.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {data.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[15px]">
                <div className="min-w-56 flex-1">
                  <p>
                    {person(r.referrer)} invited {person(r.friend)}
                  </p>
                  <p className="text-[14px] text-ink-muted">
                    Pay to {phone(r.referrer.phone)}. Joined {date(r.createdAt)}
                    {r.earnedAt ? `, earned ${date(r.earnedAt)}` : ''}
                  </p>
                  {r.note ? <p className="text-[14px] text-ink-muted">{r.note}</p> : null}
                </div>
                <div className="flex items-center gap-3">
                  {r.reward ? <span className="font-semibold tabular-nums">{npr(r.reward)}</span> : null}
                  <Pill tone={LABEL[r.status][1]}>{LABEL[r.status][0]}</Pill>
                </div>
                {can('money.manage') && (r.status === 'JOINED' || (r.status === 'EARNED' && r.reward > 0)) ? (
                  <ActionForm action={settleReferral} className="flex w-full flex-wrap gap-2 sm:w-auto">
                    <input type="hidden" name="id" value={r.id} />
                    <input name="note" aria-label="Payment reference or reason" placeholder={r.status === 'EARNED' ? 'Reference or reason' : 'Reason'} className={`${input} w-52 flex-1`} />
                    {r.status === 'EARNED' ? (
                      <Submit className={btn.secondary} name="do" value="pay">
                        Mark as paid
                      </Submit>
                    ) : null}
                    <Submit className={btn.danger} name="do" value="reject">
                      Turn down
                    </Submit>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => `/admin/referrals?${status ? `status=${status}&` : ''}page=${p}`} />
      </Sheet>
    </>
  );
}
