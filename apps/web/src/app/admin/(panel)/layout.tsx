import { redirect } from 'next/navigation';
import { Sidebar, type NavGroup } from '@/components/Sidebar';
import { api } from '@/lib/api';
import type { Stats } from '@/lib/types';
import { logout } from '../login/actions';

interface Me {
  avatarUrl: string | null;
  fullName: string;
  role: string;
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const [me, stats] = await Promise.all([api<Me>('GET', '/me'), api<Stats>('GET', '/admin/stats')]);
  if (me.role !== 'ADMIN' && me.role !== 'OPS') redirect('/admin/login');

  const groups: NavGroup[] = [
    { items: [{ href: '/admin', label: 'Dashboard', icon: 'today' }] },
    {
      title: 'Needs staff',
      items: [
        { href: '/admin/verifications', label: 'Verifications', icon: 'verify', waiting: stats.pendingVerification },
        { href: '/admin/bookings', label: 'Bookings', icon: 'booking', waiting: stats.bookings.DISPUTED ?? 0 },
        { href: '/admin/complaints', label: 'Complaints', icon: 'complaint', waiting: stats.openComplaints },
      ],
    },
    {
      title: 'Marketplace',
      items: [
        { href: '/admin/jobs', label: 'Jobs', icon: 'job' },
        { href: '/admin/projects', label: 'Projects', icon: 'project' },
        { href: '/admin/shops', label: 'Shops', icon: 'shop', waiting: stats.pendingShops },
        { href: '/admin/orders', label: 'Material orders', icon: 'order' },
        { href: '/admin/users', label: 'People', icon: 'people' },
        { href: '/admin/categories', label: 'Services', icon: 'service' },
        { href: '/admin/reviews', label: 'Reviews', icon: 'review' },
      ],
    },
    {
      title: 'Manage',
      items: [
        { href: '/admin/payments', label: 'Payments', icon: 'money' },
        { href: '/admin/referrals', label: 'Invitations', icon: 'invite', waiting: stats.referralsToPay },
        { href: '/admin/reports', label: 'Reports', icon: 'report' },
        { href: '/admin/staff', label: 'Staff', icon: 'staff' },
        { href: '/admin/activity', label: 'Audit log', icon: 'log' },
      ],
    },
    {
      title: 'Settings',
      items: [
        { href: '/admin/settings', label: 'Rules', icon: 'rules' },
        // Holds passwords for outside services, so only administrators see it.
        ...(me.role === 'ADMIN' ? [{ href: '/admin/settings/notifications', label: 'Notifications', icon: 'bell' } as const] : []),
      ],
    },
  ];

  return (
    <div className="md:flex">
      <Sidebar groups={groups} user={me} logout={logout} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-5 md:px-7 md:py-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
