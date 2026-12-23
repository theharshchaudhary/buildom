import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Field, PageHeader, Sheet, btn, input } from '@/components/ui';
import { changePassword } from './actions';

export const metadata: Metadata = { title: 'My password' };

export default function PasswordPage() {
  return (
    <>
      <PageHeader title="My password" description="Changing it signs you out on every other device." />
      <Sheet className="max-w-md">
        <ActionForm action={changePassword} className="space-y-4 p-5">
          <Field label="Current password">
            <input name="currentPassword" type="password" autoComplete="current-password" required className={input} />
          </Field>
          <Field label="New password" hint="At least 8 characters, with a letter and a number.">
            <input name="newPassword" type="password" autoComplete="new-password" required minLength={8} className={input} />
          </Field>
          <Field label="New password again">
            <input name="repeat" type="password" autoComplete="new-password" required minLength={8} className={input} />
          </Field>
          <Submit className={btn.primary}>Change password</Submit>
        </ActionForm>
      </Sheet>
    </>
  );
}
