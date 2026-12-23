import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Avatar } from '@/components/Avatar';
import { PhotoUpload } from '@/components/PhotoUpload';
import { Field, PageHeader, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { date, phone } from '@/lib/format';
import { changePassword, saveProfile } from './actions';

export const metadata: Metadata = { title: 'My profile' };

interface Me {
  fullName: string;
  phone: string;
  email: string | null;
  role: string;
  avatarUrl: string | null;
  createdAt: string;
}

export default async function ProfilePage() {
  const me = await api<Me>('GET', '/me');
  return (
    <>
      <PageHeader title="My profile" description="How you appear to other staff, and how you log in." />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_1.6fr]">
        <Sheet>
          <div className="flex flex-col items-center gap-1 px-5 py-8 text-center">
            <Avatar name={me.fullName} url={me.avatarUrl} className="size-28 text-[32px]" />
            <h2 className="mt-3 text-[20px] font-semibold">{me.fullName}</h2>
            <p className="text-ink-muted">{me.role === 'ADMIN' ? 'Administrator' : 'Operations staff'}</p>
            <PhotoUpload hasPhoto={!!me.avatarUrl} />
          </div>
          <dl className="divide-y divide-rule border-t border-rule text-[15px]">
            <div className="flex justify-between gap-4 px-5 py-3">
              <dt className="text-ink-muted">Mobile</dt>
              <dd className="tabular-nums">{phone(me.phone)}</dd>
            </div>
            <div className="flex justify-between gap-4 px-5 py-3">
              <dt className="text-ink-muted">Staff since</dt>
              <dd>{date(me.createdAt)}</dd>
            </div>
          </dl>
        </Sheet>

        <div className="space-y-4">
          <Sheet title="Details">
            <ActionForm action={saveProfile} className="space-y-4 p-5">
              <Field label="Full name">
                <input name="fullName" defaultValue={me.fullName} required minLength={2} maxLength={100} autoComplete="name" className={input} />
              </Field>
              <Field label="Email" hint="Optional.">
                <input name="email" type="email" defaultValue={me.email ?? ''} autoComplete="email" className={input} />
              </Field>
              <Field label="Mobile number" hint="You log in with this number, so it cannot be changed here.">
                <input value={phone(me.phone)} disabled className={`${input} bg-concrete text-ink-muted`} />
              </Field>
              <Submit className={btn.primary}>Save details</Submit>
            </ActionForm>
          </Sheet>
          <Sheet title="Password">
            <ActionForm action={changePassword} className="space-y-4 p-5">
              <Field label="Current password">
                <input name="currentPassword" type="password" autoComplete="current-password" required className={input} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password">
                  <input name="newPassword" type="password" autoComplete="new-password" required minLength={8} className={input} />
                </Field>
                <Field label="New password again">
                  <input name="repeat" type="password" autoComplete="new-password" required minLength={8} className={input} />
                </Field>
              </div>
              <p className="text-[14px] text-ink-muted">At least 8 characters, with a letter and a number. Changing it signs you out on other devices.</p>
              <Submit className={btn.primary}>Change password</Submit>
            </ActionForm>
          </Sheet>
        </div>
      </div>
    </>
  );
}
