'use client';

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Banner } from './ui';

export type ActionResult = { error?: string; ok?: string } | null;
export type FormAction = (prev: ActionResult, data: FormData) => Promise<ActionResult>;

const Running = createContext(false);

/**
 * A form bound to a server action. Shows the action's error or success message above the fields.
 * What was typed stays after saving; `clear` empties the form instead, for adding one thing after another.
 */
export function ActionForm({ action, children, className, clear }: { action: FormAction; children: ReactNode; className?: string; clear?: boolean }) {
  const [state, formAction, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clear && state?.ok) form.current?.reset();
  }, [clear, state]);
  return (
    <form
      ref={form}
      className={className}
      // Not `action={formAction}`: React empties such a form, even when the action fails.
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(data));
      }}
    >
      {state?.error ? (
        <div className="col-span-full mb-3">
          <Banner tone="bad">{state.error}</Banner>
        </div>
      ) : null}
      {state?.ok ? (
        <div className="col-span-full mb-3">
          <Banner tone="ok">{state.ok}</Banner>
        </div>
      ) : null}
      <Running value={pending}>{children}</Running>
    </form>
  );
}

/** Submit button that shows progress while its form's action runs. `ask` makes sure before something that can't be undone. */
export function Submit({ children, className, pendingLabel, name, value, ask, label, disabled }: { children: ReactNode; className: string; pendingLabel?: string; name?: string; value?: string; ask?: string; label?: string; disabled?: boolean }) {
  const running = useContext(Running);
  const { pending } = useFormStatus();
  const busy = running || pending;
  return (
    <button
      type="submit"
      className={className}
      disabled={busy || disabled}
      name={name}
      value={value}
      aria-busy={busy}
      aria-label={label}
      title={label}
      onClick={ask ? (e) => { if (!window.confirm(ask)) e.preventDefault(); } : undefined}
    >
      {busy ? (pendingLabel ?? (label ? children : 'Saving…')) : children}
    </button>
  );
}
