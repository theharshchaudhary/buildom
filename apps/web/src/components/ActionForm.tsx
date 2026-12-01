'use client';

import { useActionState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Banner } from './ui';

export type ActionResult = { error?: string; ok?: string } | null;
export type FormAction = (prev: ActionResult, data: FormData) => Promise<ActionResult>;

/** A form bound to a server action. Shows the action's error or success message above the fields. */
export function ActionForm({ action, children, className }: { action: FormAction; children: ReactNode; className?: string }) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {state?.error ? (
        <div className="mb-3">
          <Banner tone="bad">{state.error}</Banner>
        </div>
      ) : null}
      {state?.ok ? (
        <div className="mb-3">
          <Banner tone="ok">{state.ok}</Banner>
        </div>
      ) : null}
      {children}
    </form>
  );
}

/** Submit button that shows progress while its form's action runs. */
export function Submit({ children, className, pendingLabel, name, value }: { children: ReactNode; className: string; pendingLabel?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value} aria-busy={pending}>
      {pending ? (pendingLabel ?? 'Saving…') : children}
    </button>
  );
}
