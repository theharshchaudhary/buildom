import Link from 'next/link';
import { btn } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-[26px] font-semibold">This page does not exist</h1>
      <p className="mt-2 text-ink-muted">The link may be old, or the item was removed.</p>
      <Link href="/admin" className={`${btn.primary} mt-6`}>
        Go to the dashboard
      </Link>
    </div>
  );
}
