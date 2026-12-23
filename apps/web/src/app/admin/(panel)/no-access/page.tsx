import type { Metadata } from 'next';
import Link from 'next/link';
import { btn } from '@/components/ui';

export const metadata: Metadata = { title: 'No access' };

export default function NoAccessPage() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-[26px] font-semibold">Your role does not include this page</h1>
      <p className="mt-2 text-ink-muted">An administrator can change what your role may do under Staff roles.</p>
      <Link href="/admin" className={`${btn.primary} mt-6`}>
        Go to the dashboard
      </Link>
    </div>
  );
}
