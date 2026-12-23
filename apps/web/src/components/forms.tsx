import type { ReactNode } from 'react';
import { ActionForm, Submit, type FormAction } from './ActionForm';
import { Icon } from './Icon';
import { btn, input, textarea } from './ui';

/** The same text in English and Nepali, side by side. Fields are called `nameEn` and `nameNe`. */
export function Both({ name, label, en = '', ne = '', rows, max, optional, hint, placeholders }: { name: string; label: string; en?: string; ne?: string; rows?: number; max?: number; optional?: boolean; hint?: string; placeholders?: [string, string] }) {
  const box = (lang: 'En' | 'Ne', value: string, i: 0 | 1) => {
    const common = { name: name + lang, defaultValue: value, maxLength: max, required: !optional, lang: lang === 'Ne' ? 'ne' : undefined, placeholder: placeholders?.[i] };
    return (
      <label className="block space-y-1.5">
        <span className="block text-[14px] font-semibold">
          {label} <span className="font-normal text-ink-muted">in {lang === 'En' ? 'English' : 'Nepali'}{optional ? ' (optional)' : ''}</span>
        </span>
        {rows ? <textarea {...common} rows={rows} className={textarea} /> : <input {...common} className={input} />}
      </label>
    );
  };
  return (
    <div className="space-y-1.5">
      <div className="grid gap-4 sm:grid-cols-2">
        {box('En', en, 0)}
        {box('Ne', ne, 1)}
      </div>
      {hint ? <p className="text-[13px] text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export function Tick({ name, label, hint, checked, disabled }: { name: string; label: ReactNode; hint?: ReactNode; checked?: boolean; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? 'text-ink-subtle' : 'cursor-pointer'}`}>
      <input type="checkbox" name={name} value="true" defaultChecked={checked} disabled={disabled} className="mt-0.5 size-5 shrink-0 accent-navy-700" />
      <span className="text-[15px]">
        <span className="font-semibold">{label}</span>
        {hint ? <span className="block text-[14px] text-ink-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Choice({ name, options, value, label }: { name: string; options: readonly { value: string; label: string }[]; value?: string; label?: string }) {
  return (
    <select name={name} defaultValue={value} aria-label={label} className={input}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Up and down buttons for a row in an ordered list. */
export function Mover({ action, id, first, last, what, extra }: { action: FormAction; id: string; first: boolean; last: boolean; what: string; extra?: ReactNode }) {
  const b = 'grid size-9 place-items-center rounded-md text-ink-muted hover:bg-navy-50 hover:text-navy-700 disabled:opacity-25';
  return (
    <ActionForm action={action} className="flex shrink-0">
      <input type="hidden" name="id" value={id} />
      {extra}
      <Submit className={b} name="move" value="up" disabled={first} label={`Move ${what} up`}>
        <Icon name="up" className="size-4" />
      </Submit>
      <Submit className={b} name="move" value="down" disabled={last} label={`Move ${what} down`}>
        <Icon name="down" className="size-4" />
      </Submit>
    </ActionForm>
  );
}

/** A row that opens to be edited. */
export function EditRow({ summary, before, children, open }: { summary: ReactNode; before?: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <div className="flex items-start">
      {before ? <div className="py-1.5 pl-2">{before}</div> : null}
      <details className="group min-w-0 flex-1" open={open}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] hover:bg-concrete/40 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">{summary}</span>
          <span className="w-10 text-right text-[14px] font-semibold text-navy-700 group-open:hidden">Edit</span>
          <span className="hidden w-10 text-right text-[14px] font-semibold text-navy-700 group-open:inline">Close</span>
        </summary>
        <div className="space-y-4 border-t border-rule bg-concrete/40 p-5">{children}</div>
      </details>
    </div>
  );
}

export function Remove({ action, id, ask, children = 'Delete', extra }: { action: FormAction; id: string; ask: string; children?: ReactNode; extra?: ReactNode }) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="id" value={id} />
      {extra}
      <Submit className={btn.danger} ask={ask} pendingLabel="Deleting…">
        {children}
      </Submit>
    </ActionForm>
  );
}
