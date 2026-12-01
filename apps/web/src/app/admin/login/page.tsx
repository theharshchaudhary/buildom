import type { Metadata } from 'next';
import Image from 'next/image';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Field, btn, input } from '@/components/ui';
import { login } from './actions';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(320px,5fr)_7fr]">
      <aside className="relative hidden flex-col justify-between bg-navy-700 p-10 text-white md:flex">
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="" width={52} height={52} className="rounded-full bg-white" priority />
          <span className="font-[family-name:var(--font-display)] text-xl font-semibold">Buildom</span>
        </div>
        <div className="max-w-sm">
          <p className="font-[family-name:var(--font-display)] text-[34px] font-semibold leading-[1.15]">
            Every worker checked. Every dispute settled.
          </p>
          <p className="mt-4 text-navy-100">
            The operations console for Buildom staff: verify workers, keep bookings moving, resolve complaints.
          </p>
        </div>
        <p className="text-[14px] text-navy-200">Build Better Together</p>
        <div className="hazard absolute inset-y-0 right-0 w-2" aria-hidden />
      </aside>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 md:hidden">
            <Image src="/logo.png" alt="" width={44} height={44} className="rounded-full bg-white" />
            <span className="font-[family-name:var(--font-display)] text-lg font-semibold text-navy-700">Buildom</span>
          </div>
          <h1 className="text-[26px] font-semibold">Log in to operations</h1>
          <p className="mt-1 mb-6 text-ink-muted">Use your staff mobile number and password.</p>
          <ActionForm action={login} className="space-y-4">
            <input type="hidden" name="next" value={next ?? ''} />
            <Field label="Mobile number">
              <div className="flex">
                <span className="inline-flex items-center rounded-l-md border border-r-0 border-rule bg-concrete px-3 text-ink-muted">+977</span>
                <input name="phone" inputMode="tel" autoComplete="tel" maxLength={10} required placeholder="98XXXXXXXX" className={`${input} rounded-l-none`} />
              </div>
            </Field>
            <Field label="Password">
              <input name="password" type="password" autoComplete="current-password" required className={input} />
            </Field>
            <Submit className={`${btn.primary} w-full`} pendingLabel="Logging in…">
              Log in
            </Submit>
          </ActionForm>
        </div>
      </section>
    </main>
  );
}
