import { CORE_PAGES, type PageInput } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Remove } from '@/components/forms';
import { Pill } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { removePage } from '../actions';
import { PageEditor } from './PageEditor';

export const metadata: Metadata = { title: 'Edit page' };

export default async function EditPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let p: PageInput;
  try {
    p = await api<PageInput>('GET', `/admin/pages/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/pages" className="font-semibold text-navy-700 hover:underline">
          Pages
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">{p.titleEn}</h1>
        <Pill tone={p.published ? 'ok' : 'neutral'}>{p.published ? 'Published' : 'Draft'}</Pill>
        {p.published ? (
          <a href={`/p/${slug}`} target="_blank" className="text-[15px] font-semibold text-navy-700 hover:underline">
            Open on the web
          </a>
        ) : null}
      </header>
      <PageEditor key={String(p.published)} slug={slug} page={p} />
      {(CORE_PAGES as readonly string[]).includes(slug) ? null : (
        <div className="mt-6">
          <Remove action={removePage} id={slug} ask={`Delete ${p.titleEn}?`}>
            Delete page
          </Remove>
        </div>
      )}
    </>
  );
}
