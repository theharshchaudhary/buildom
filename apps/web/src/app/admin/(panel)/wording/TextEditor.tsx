'use client';

import { placeholdersIn } from '@buildom/shared';
import { useEffect, useState, useTransition } from 'react';
import { Banner, Pill, Sheet, btn, textarea } from '@/components/ui';
import { saveTexts } from './actions';

export interface TextRow {
  key: string;
  /** As built. */
  en: string;
  ne: string;
  nowEn: string;
  nowNe: string;
}

export function TextEditor({ rows }: { rows: TextRow[] }) {
  const [edits, setEdits] = useState<Record<string, { en: string; ne: string }>>({});
  const [result, setResult] = useState<{ error?: string; fields?: Record<string, string>; ok?: string }>({});
  const [pending, start] = useTransition();
  const value = (r: TextRow) => edits[r.key] ?? { en: r.nowEn, ne: r.nowNe };
  const dirty = rows.filter((r) => value(r).en !== r.nowEn || value(r).ne !== r.nowNe);

  useEffect(() => {
    if (!dirty.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty.length]);

  const set = (r: TextRow, part: Partial<{ en: string; ne: string }>) => {
    setResult({});
    setEdits((e) => ({ ...e, [r.key]: { ...value(r), ...part } }));
  };
  const save = () =>
    start(async () => {
      const n = dirty.length;
      const res = await saveTexts(dirty.map((r) => ({ key: r.key, ...value(r) })));
      if (!res.error) setEdits({});
      setResult(res.error ? res : { ok: `${n} ${n === 1 ? 'text' : 'texts'} saved. The apps show it the next time they are opened.` });
    });

  return (
    <>
      <Sheet>
        <ul className="divide-y divide-rule">
          {rows.map((r) => {
            const v = value(r);
            const changed = v.en !== r.en || v.ne !== r.ne;
            const slots = placeholdersIn(r.en);
            return (
              <li key={r.key} className="px-5 py-4">
                <div className="grid gap-3 md:grid-cols-2">
                  {(['en', 'ne'] as const).map((l) => {
                    const problem = result.fields?.[`${r.key}.${l}`];
                    return (
                      <div key={l}>
                        <textarea
                          aria-label={`${r.en}, in ${l === 'en' ? 'English' : 'Nepali'}`}
                          aria-invalid={!!problem}
                          lang={l === 'ne' ? 'ne' : undefined}
                          value={v[l]}
                          onChange={(e) => set(r, { [l]: e.target.value })}
                          maxLength={1000}
                          rows={Math.min(5, Math.ceil(Math.max(r[l].length, v[l].length) / 46) || 1)}
                          className={`${textarea} ${problem ? 'border-bad' : v[l] !== r[l] ? 'border-navy-300 bg-navy-50/50' : ''}`}
                        />
                        {problem ? <p className="mt-1 text-[14px] text-bad">{problem}</p> : null}
                        {v[l] !== r[l] ? <p className="mt-1 text-[13px] text-ink-muted">Original: {r[l]}</p> : null}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1.5 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted">
                  {slots.length ? <span>Keep {slots.map((s) => `{{${s}}}`).join(' and ')}: the app fills {slots.length === 1 ? 'it' : 'them'} in.</span> : null}
                  {changed ? (
                    <>
                      <Pill tone="navy">Changed</Pill>
                      <button type="button" className="font-semibold text-navy-700 hover:underline" onClick={() => set(r, { en: r.en, ne: r.ne })}>
                        Put the original back
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Sheet>
      <div className="sticky bottom-0 z-10 -mx-1 mt-3 space-y-2 bg-concrete/95 px-1 py-3">
        {result.error ? <Banner tone="bad">{result.fields ? 'Nothing was saved yet. Fix the text marked in red.' : result.error}</Banner> : null}
        {result.ok ? <Banner tone="ok">{result.ok}</Banner> : null}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btn.primary} disabled={!dirty.length || pending} onClick={save}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
          {dirty.length ? (
            <>
              <button type="button" className={btn.quiet} disabled={pending} onClick={() => { setEdits({}); setResult({}); }}>
                Undo all
              </button>
              <span className="text-[15px] text-ink-muted">
                {dirty.length} not saved yet
              </span>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
