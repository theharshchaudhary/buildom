import type { Brand } from '@buildom/shared';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { BrandForm } from './BrandForm';

export const metadata: Metadata = { title: 'Branding and contact' };

export default async function BrandingPage() {
  const brand = await api<Brand>('GET', '/admin/brand');
  return (
    <>
      <PageHeader title="Branding and contact" description="The name, logo and colours of the apps and this panel, and how people reach you." />
      <BrandForm brand={brand} />
    </>
  );
}
