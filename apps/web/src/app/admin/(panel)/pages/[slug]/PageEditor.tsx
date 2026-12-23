'use client';

import type { PageInput } from '@buildom/shared';
import { useState } from 'react';
import { ActionForm, Submit } from '@/components/ActionForm';
import { PageBody } from '@/components/PageBody';
import { Both } from '@/components/forms';
import { Sheet, btn, textarea } from '@/components/ui';
import { savePage } from '../actions';

const LANGS = [
  { key: 'bodyEn', label: 'English' },
  { key: 'bodyNe', label: 'Nepali' },
] as const;

export function PageEditor({ slug, page }: { slug: string; page: PageInput }) {
  const [lang, setLang] = useState<'bodyEn' | 'bodyNe'>('bodyEn');
  const [body, setBody] = useState({ bodyEn: page.bodyEn, bodyNe: page.bodyNe });
  return (
    <ActionForm action={savePage} className="space-y-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="published" value={String(page.published)} />
      {/* Both languages are saved, whichever one is open. */}
      <input type="hidden" name="bodyEn" value={body.bodyEn} />
      <input type="hidden" name="bodyNe" value={body.bodyNe} />
      <Sheet title="Title">
        <div className="p-5">
          <Both name="title" label="Title" en={page.titleEn} ne={page.titleNe} max={100} />
        </div>
      </Sheet>
      <Sheet
        title="Text"
        aside={
          <span role="group" aria-label="Language" className="flex rounded-md border border-rule p-0.5">
            {LANGS.map((l) => (
              <button key={l.key} type="button" aria-pressed={lang === l.key} onClick={() => setLang(l.key)} className={`rounded px-3 py-1 text-[14px] font-semibold ${lang === l.key ? 'bg-navy-700 text-white' : 'text-ink-muted hover:text-navy-700'}`}>
                {l.label}
                {body[l.key].trim() ? '' : ' (empty)'}
              </button>
            ))}
          </span>
        }
      >
        <div className="grid lg:grid-cols-2">
          <div className="space-y-2 p-5">
            <textarea
              aria-label={lang === 'bodyEn' ? 'Text in English' : 'Text in Nepali'}
              lang={lang === 'bodyNe' ? 'ne' : undefined}
              value={body[lang]}
              onChange={(e) => setBody((b) => ({ ...b, [lang]: e.target.value }))}
              maxLength={60_000}
              rows={24}
              className={textarea}
            />
            <p className="text-[13px] text-ink-muted">Start a line with # for a heading, or - for a bullet. Leave an empty line between paragraphs.</p>
          </div>
          <div className="border-t border-rule bg-concrete/40 p-5 lg:border-t-0 lg:border-l lg:rounded-br-xl">
            <p className="mb-3 text-[14px] font-semibold text-ink-muted">How it will look</p>
            <div lang={lang === 'bodyNe' ? 'ne' : undefined} className="max-h-[38rem] overflow-y-auto rounded-xl border border-rule bg-white p-5">
              {body[lang].trim() ? <PageBody body={body[lang]} /> : <p className="text-ink-muted">Nothing written yet.</p>}
            </div>
          </div>
        </div>
      </Sheet>
      <div className="flex flex-wrap gap-2">
        <Submit className={btn.primary} name="do" value={page.published ? 'save' : 'publish'}>
          {page.published ? 'Save changes' : 'Publish'}
        </Submit>
        <Submit className={btn.secondary} name="do" value="draft" ask={page.published ? 'Take this page out of the app? You can publish it again.' : undefined}>
          {page.published ? 'Unpublish' : 'Save as a draft'}
        </Submit>
      </div>
    </ActionForm>
  );
}
