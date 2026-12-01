import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { AccountPill, LevelPill, Sheet, VerificationPill, btn, input } from '@/components/ui';
import { describeAction } from '@/lib/activity';
import { ApiError, api } from '@/lib/api';
import { date, dateTime, npr, phone } from '@/lib/format';
import type { UserDetail } from '@/lib/types';
import { setAccountStatus } from '../actions';

export const metadata: Metadata = { title: 'Person' };

const ROLE_LABEL = { CUSTOMER: 'Customer', WORKER: 'Worker', ADMIN: 'Administrator', OPS: 'Operations staff' } as const;

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let u: UserDetail;
  try {
    u = await api<UserDetail>('GET', `/admin/users/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const w = u.workerProfile;

  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/users" className="font-semibold text-navy-700 hover:underline">
          People
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">{u.fullName}</h1>
        <AccountPill status={u.status} />
        {w ? <LevelPill level={w.verificationLevel} /> : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Sheet title="Account">
            <dl className="divide-y divide-rule text-[15px]">
              {[
                ['Type', ROLE_LABEL[u.role]],
                ['Mobile', phone(u.phone)],
                ['Email', u.email ?? '—'],
                ['Language', u.locale === 'ne' ? 'Nepali' : 'English'],
                ['Joined', date(u.createdAt)],
                ['Bookings made', String(u._count.customerBookings)],
                ['Complaints filed', String(u._count.complaints)],
                ['Complaints against', String(u._count.complaintsAgainst)],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[11rem_1fr] gap-3 px-5 py-2.5">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </Sheet>

          {w ? (
            <Sheet
              title="Worker profile"
              aside={
                <Link href={`/admin/verifications/${u.id}`} className="text-[14px] font-semibold text-navy-700 hover:underline">
                  Open verification
                </Link>
              }
            >
              <dl className="divide-y divide-rule text-[15px]">
                {[
                  ['Verification', <VerificationPill key="v" status={w.verificationStatus} />],
                  ['Skills', w.skills.map((s) => s.category.nameEn).join(', ') || '—'],
                  ['Experience', `${w.experienceYears} years`],
                  ['Rate', w.hourlyRate ? `${npr(w.hourlyRate)} per hour` : '—'],
                  ['Area', w.city ? `${w.city}, ${w.serviceRadiusKm} km` : '—'],
                  ['Taking work', w.isAvailable ? 'Yes' : 'No'],
                  ['Jobs completed', String(w.jobsCompleted)],
                  ['Rating', w.ratingCount ? `${w.ratingAvg.toFixed(1)} from ${w.ratingCount} reviews` : 'No reviews yet'],
                ].map(([k, v]) => (
                  <div key={String(k)} className="grid grid-cols-[11rem_1fr] gap-3 px-5 py-2.5">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </Sheet>
          ) : null}

          {u.addresses.length ? (
            <Sheet title="Saved addresses">
              <ul className="divide-y divide-rule text-[15px]">
                {u.addresses.map((a) => (
                  <li key={a.id} className="px-5 py-2.5">
                    <span className="font-semibold">{a.label}:</span> {[a.line1, a.area, a.city].filter(Boolean).join(', ')}
                  </li>
                ))}
              </ul>
            </Sheet>
          ) : null}
        </div>

        <div className="space-y-6">
          {u.role !== 'ADMIN' ? (
            <Sheet title="Account status">
              <ActionForm action={setAccountStatus} className="space-y-3 p-5">
                <input type="hidden" name="userId" value={u.id} />
                <p className="text-[14px] text-ink-muted">
                  Suspending signs the person out everywhere and blocks the app until reactivated. Only administrators can change this.
                </p>
                <label className="block">
                  <span className="mb-1.5 block text-[14px] font-semibold">Reason</span>
                  <input name="reason" className={input} placeholder="e.g. Fake identity document, complaint #…" />
                </label>
                <div className="flex flex-wrap gap-2">
                  {u.status !== 'SUSPENDED' ? (
                    <Submit className={btn.danger} name="status" value="SUSPENDED">
                      Suspend account
                    </Submit>
                  ) : null}
                  {u.status !== 'ACTIVE' ? (
                    <Submit className={btn.secondary} name="status" value="ACTIVE">
                      Reactivate account
                    </Submit>
                  ) : null}
                </div>
              </ActionForm>
            </Sheet>
          ) : null}

          <Sheet title="History">
            {u.history.length === 0 ? (
              <p className="px-5 py-6 text-ink-muted">Nothing recorded yet.</p>
            ) : (
              <ol className="divide-y divide-rule">
                {u.history.map((h) => (
                  <li key={h.id} className="px-5 py-2.5 text-[15px]">
                    <span className="font-semibold">{h.actor?.fullName ?? 'System'}</span> {describeAction(h.action)}
                    {typeof h.meta?.reason === 'string' ? <span className="text-ink-muted"> ({h.meta.reason})</span> : null}
                    <span className="block text-[13px] text-ink-subtle">{dateTime(h.createdAt)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Sheet>
        </div>
      </div>
    </>
  );
}
