import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Both } from '@/components/forms';
import { PageHeader, Pill, Sheet, btn } from '@/components/ui';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { addPage } from './actions';

export const metadata: Metadata = { title: 'Pages' };

interface Row {
  slug: string;
  titleEn: string;
  titleNe: string;
  published: boolean;
  updatedAt: string;
}

export default async function PagesPage() {
  const pages = await api<Row[]>('GET', '/admin/pages');
  return (
    <>
      <PageHeader title="Pages" description="Terms, privacy and anything else you want people to read. Published pages are listed under Help and support in the app, and each has a web address for the app stores." />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Sheet>
          <ul className="divide-y divide-rule">
            {pages.map((p) => (
              <li key={p.slug}>
                <Link href={`/admin/pages/${p.slug}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 text-[15px] hover:bg-concrete/40">
                  <span className="font-semibold text-navy-700">{p.titleEn}</span>
                  <span lang="ne" className="text-ink-muted">
                    {p.titleNe}
                  </span>
                  <Pill tone={p.published ? 'ok' : 'neutral'}>{p.published ? 'Published' : 'Draft'}</Pill>
                  <span className="ml-auto text-[14px] text-ink-muted">Changed {date(p.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Sheet>
        <Sheet title="Add a page">
          <ActionForm action={addPage} className="space-y-4 p-5">
            <Both name="title" label="Title" max={100} />
            <Submit className={`${btn.primary} w-full`}>Add page</Submit>
          </ActionForm>
        </Sheet>
      </div>
    </>
  );
}
