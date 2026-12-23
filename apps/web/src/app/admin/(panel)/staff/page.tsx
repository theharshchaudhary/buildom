import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Avatar } from '@/components/Avatar';
import { Choice } from '@/components/forms';
import { AccountPill, Field, PageHeader, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, phone } from '@/lib/format';
import { getStaff } from '@/lib/staff';
import type { AccountStatus } from '@/lib/types';
import { addStaff, manageStaff } from './actions';

export const metadata: Metadata = { title: 'Staff' };

interface Staff {
  id: string;
  fullName: string;
  phone: string;
  role: 'ADMIN' | 'OPS';
  staffRole: { id: string; name: string } | null;
  status: AccountStatus;
  avatarUrl: string | null;
  lastSeenAt: string | null;
}

export default async function StaffPage() {
  const [{ me, isAdmin }, staff, roles] = await Promise.all([getStaff(), api<Staff[]>('GET', '/admin/staff'), api<{ id: string; name: string }[]>('GET', '/admin/roles')]);
  const access = [...roles.map((r) => ({ value: r.id, label: r.name })), { value: 'ADMIN', label: 'Administrator, can do everything' }];
  return (
    <>
      <PageHeader title="Staff" description="Everyone who can use this panel. What each person sees depends on their role." />
      <div className={`grid grid-cols-1 items-start gap-4 ${isAdmin ? 'xl:grid-cols-[2fr_1fr]' : ''}`}>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {staff.map((s) => (
            <li key={s.id}>
              <Sheet className="h-full">
                <div className="flex items-center gap-3 p-5">
                  <Avatar name={s.fullName} url={s.avatarUrl} className="size-12 text-[17px]" />
                  <div className="min-w-0">
                    <h2 className="truncate text-[17px] font-semibold">
                      {s.fullName}
                      {s.id === me.id ? <span className="font-normal text-ink-muted"> (you)</span> : null}
                    </h2>
                    <p className="tabular-nums text-ink-muted">{phone(s.phone)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 px-5 pb-4 text-[14px] text-ink-muted">
                  <Pill tone={s.role === 'ADMIN' ? 'navy' : 'neutral'}>{s.role === 'ADMIN' ? 'Administrator' : (s.staffRole?.name ?? 'No role')}</Pill>
                  {s.status !== 'ACTIVE' ? <AccountPill status={s.status} /> : null}
                  <span>{s.lastSeenAt ? `Active ${ago(s.lastSeenAt)}` : 'Never logged in'}</span>
                </div>
                {isAdmin && s.id !== me.id ? (
                  <details className="border-t border-rule">
                    <summary className="cursor-pointer px-5 py-3 text-[15px] font-semibold text-navy-700">Manage</summary>
                    <ActionForm action={manageStaff} className="space-y-3 px-5 pb-5">
                      <input type="hidden" name="id" value={s.id} />
                      <div className="flex gap-2">
                        <Choice name="access" label="Role" options={s.role === 'OPS' && !s.staffRole ? [{ value: '', label: 'Pick a role' }, ...access] : access} value={s.role === 'ADMIN' ? 'ADMIN' : (s.staffRole?.id ?? '')} />
                        <Submit className={btn.secondary} name="do" value="ACCESS">
                          Change role
                        </Submit>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Submit className={btn.secondary} name="do" value="PASSWORD">
                          Give a new password
                        </Submit>
                        {s.status === 'ACTIVE' ? (
                          <Submit className={btn.danger} name="do" value="SUSPENDED" ask={`Remove ${s.fullName} from the panel? They are signed out at once. You can restore access later.`}>
                            Remove access
                          </Submit>
                        ) : (
                          <Submit className={btn.secondary} name="do" value="ACTIVE">
                            Restore access
                          </Submit>
                        )}
                      </div>
                    </ActionForm>
                  </details>
                ) : null}
              </Sheet>
            </li>
          ))}
        </ul>

        {isAdmin ? (
          <Sheet title="Add staff">
            <ActionForm action={addStaff} clear className="space-y-4 p-5">
              <Field label="Full name">
                <input name="fullName" required minLength={2} className={input} />
              </Field>
              <Field label="Mobile number">
                <input name="phone" required inputMode="tel" maxLength={10} placeholder="98XXXXXXXX" className={input} />
              </Field>
              <Field label="Role">
                <Choice name="access" options={access} />
              </Field>
              <p className="text-[14px] text-ink-muted">
                Decide what each role may do under{' '}
                <Link href="/admin/staff/roles" className="font-semibold text-navy-700 hover:underline">
                  Staff roles
                </Link>
                .
              </p>
              <Submit className={`${btn.primary} w-full`}>Add staff member</Submit>
              <p className="text-[14px] text-ink-muted">You will get a temporary password to pass on. It is shown only once.</p>
            </ActionForm>
          </Sheet>
        ) : null}
      </div>
    </>
  );
}
