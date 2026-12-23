import type { Metadata } from 'next';
import { brandStyle, logoSrc } from '@/lib/brand';
import { getContent } from '@/lib/staff';

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = await getContent();
  return {
    title: { default: `${brand.appName} admin`, template: `%s · ${brand.appName} admin` },
    icons: { icon: brand.logoUrl ? logoSrc(brand) : '/icon.png' },
  };
}

/** Paints everything under /admin in the colours chosen under Branding. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { brand } = await getContent();
  return <div style={brandStyle(brand)}>{children}</div>;
}
