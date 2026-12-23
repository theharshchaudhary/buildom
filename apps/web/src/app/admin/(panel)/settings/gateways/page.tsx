import { GATEWAYS, type Gateway } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { GatewayForm, type GatewayView } from './GatewayForm';

export const metadata: Metadata = { title: 'Payment gateways' };

export default async function GatewaysPage() {
  const views = await api<Record<Gateway, GatewayView>>('GET', '/admin/gateways');
  return (
    <>
      <PageHeader
        title="Payment gateways"
        description={
          <>
            Let customers pay inside the app. The money goes to your merchant account, and you pay workers and shops from there under{' '}
            <Link href="/admin/payments/settlements" className="font-semibold text-navy-700 hover:underline">
              Settlements
            </Link>
            . Paying each other directly keeps working either way.
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {GATEWAYS.map((g) => (
          <GatewayForm key={g} gateway={g} view={views[g]} />
        ))}
      </div>
    </>
  );
}
