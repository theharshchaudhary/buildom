import Link from 'next/link';
import { btn, input } from './ui';

/** Plain GET search. `keep` carries the current filter along. */
export function SearchBox({ action, q, label, placeholder, keep = {} }: { action: string; q?: string; label: string; placeholder: string; keep?: Record<string, string | undefined> }) {
  const kept = Object.entries(keep).filter((e): e is [string, string] => !!e[1]);
  return (
    <form action={action} role="search" className="mb-4 flex max-w-xl gap-2">
      {kept.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input key={q} name="q" type="search" defaultValue={q} aria-label={label} placeholder={placeholder} className={input} />
      <button type="submit" className={btn.primary}>
        Search
      </button>
      {q ? (
        <Link href={kept.length ? `${action}?${new URLSearchParams(kept)}` : action} className={btn.quiet}>
          Clear
        </Link>
      ) : null}
    </form>
  );
}
