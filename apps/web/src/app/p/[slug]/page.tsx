import type { PageInput } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Logo } from '@/components/Logo';
import { PageBody } from '@/components/PageBody';
import { brandStyle, logoSrc } from '@/lib/brand';
import { date } from '@/lib/format';
import { API_URL } from '@/lib/session';
import { getContent } from '@/lib/staff';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> };

const load = cache(async (slug: string) => {
  const res = await fetch(`${API_URL}/pages/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error('The page could not be loaded.');
  return (await res.json()) as PageInput & { updatedAt: string };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [p, { brand }] = await Promise.all([load((await params).slug), getContent()]);
  return { title: `${p.titleEn} · ${brand.appName}`, robots: { index: true, follow: true }, icons: { icon: brand.logoUrl ? logoSrc(brand) : '/icon.png' } };
}

/** Terms, privacy and other published pages, open to everyone. The app stores ask for these addresses. */
export default async function PublicPage({ params, searchParams }: Props) {
  const [{ slug }, { lang }, { brand }] = await Promise.all([params, searchParams, getContent()]);
  const p = await load(slug);
  const ne = lang === 'ne';
  return (
    <main style={brandStyle(brand)} className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <header className="mb-6 flex items-center justify-between gap-4">
        <span className="flex items-center gap-3">
          <Logo src={logoSrc(brand)} />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold text-navy-900">{ne ? brand.appNameNe : brand.appName}</span>
        </span>
        <Link href={ne ? `/p/${slug}` : `/p/${slug}?lang=ne`} lang={ne ? 'en' : 'ne'} className="font-semibold text-navy-700 hover:underline">
          {ne ? 'English' : 'नेपाली'}
        </Link>
      </header>
      <article lang={ne ? 'ne' : 'en'} className="rounded-xl border border-rule bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-[26px] font-semibold">{ne ? p.titleNe : p.titleEn}</h1>
        <p className="mt-1 mb-5 text-[14px] text-ink-muted">
          {ne ? 'पछिल्लो परिवर्तन' : 'Last changed'} {date(p.updatedAt)}
        </p>
        <PageBody body={ne ? p.bodyNe : p.bodyEn} />
      </article>
    </main>
  );
}
