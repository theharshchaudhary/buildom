import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Avatar } from '@/components/Avatar';
import { AccountPill, Field, PageHeader, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, phone } from '@/lib/format';
import type { AccountStatus } from '@/lib/types';
import { addStaff, manageStaff } from './actions';

export const metadata: Metadata = { title: 'Staff' };

interface Staff {
  id: string;
  fullName: string;
  phone: string;
  role: 'ADMIN' | 'OPS';
  status: AccountStatus;
  avatarUrl: string | null;
  lastSeenAt: string | null;
}

export default async function StaffPage() {
  const [me, staff] = await Promise.all([api<{ id: string; role: string }>('GET', '/me'), api<Staff[]>('GET', '/admin/staff')]);
  const isAdmin = me.role === 'ADMIN';
  return (
    <>
      <PageHeader title="Staff" description="Everyone who can use this panel. Operations staff run the queues; administrators can also change rules, staff and accounts." />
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
                  <Pill tone={s.role === 'ADMIN' ? 'navy' : 'neutral'}>{s.role === 'ADMIN' ? 'Administrator' : 'Operations'}</Pill>
                  {s.status !== 'ACTIVE' ? <AccountPill status={s.status} /> : null}
                  <span>{s.lastSeenAt ? `Active ${ago(s.lastSeenAt)}` : 'Never logged in'}</span>
                </div>
                {isAdmin && s.id !== me.id ? (
                  <details className="border-t border-rule">
                    <summary className="cursor-pointer px-5 py-3 text-[15px] font-semibold text-navy-700">Manage</summary>
                    <ActionForm action={manageStaff} className="space-y-3 px-5 pb-5">
                      <input type="hidden" name="id" value={s.id} />
                      <div className="flex flex-wrap gap-2">
                        <Submit className={btn.secondary} name="do" value={s.role === 'ADMIN' ? 'OPS' : 'ADMIN'}>
                          {s.role === 'ADMIN' ? 'Make operations staff' : 'Make administrator'}
                        </Submit>
                        <Submit className={btn.secondary} name="do" value="PASSWORD">
                          Give a new password
                        </Submit>
                        {s.status === 'ACTIVE' ? (
                          <Submit className={btn.danger} name="do" value="SUSPENDED">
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
            <ActionForm action={addStaff} className="space-y-4 p-5">
              <Field label="Full name">
                <input name="fullName" required minLength={2} className={input} />
              </Field>
              <Field label="Mobile number">
                <input name="phone" required inputMode="tel" maxLength={10} placeholder="98XXXXXXXX" className={input} />
              </Field>
              <Field label="Role">
                <select name="role" className={input} defaultValue="OPS">
                  <option value="OPS">Operations staff</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </Field>
              <Submit className={`${btn.primary} w-full`}>Add staff member</Submit>
              <p className="text-[14px] text-ink-muted">You will get a temporary password to pass on. It is shown only once.</p>
            </ActionForm>
          </Sheet>
        ) : null}
      </div>
    </>
  );
}
