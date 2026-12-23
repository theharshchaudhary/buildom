import { redirect } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { api } from '@/lib/api';
import type { Stats } from '@/lib/types';
import { logout } from '../login/actions';

interface Me {
  fullName: string;
  role: string;
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const [me, stats] = await Promise.all([api<Me>('GET', '/me'), api<Stats>('GET', '/admin/stats')]);
  if (me.role !== 'ADMIN' && me.role !== 'OPS') redirect('/admin/login');

  const items = [
    { href: '/admin', label: 'Today' },
    { href: '/admin/verifications', label: 'Verifications', waiting: stats.pendingVerification },
    { href: '/admin/complaints', label: 'Complaints', waiting: stats.openComplaints },
    { href: '/admin/bookings', label: 'Bookings', waiting: stats.bookings.DISPUTED ?? 0 },
    { href: '/admin/users', label: 'People' },
    { href: '/admin/categories', label: 'Services' },
    { href: '/admin/settings', label: 'Rules' },
    { href: '/admin/activity', label: 'Audit log' },
    { href: '/admin/password', label: 'My password' },
  ];

  return (
    <div className="lg:flex">
      <Sidebar items={items} user={me} logout={logout} />
      <main className="min-w-0 flex-1 px-5 py-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
