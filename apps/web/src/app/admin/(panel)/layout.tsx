import type { Permission } from '@buildom/shared';
import { redirect } from 'next/navigation';
import { Sidebar, type NavItem } from '@/components/Sidebar';
import { api } from '@/lib/api';
import { logoSrc } from '@/lib/brand';
import { getContent, getStaff } from '@/lib/staff';
import type { Stats } from '@/lib/types';
import { logout } from '../login/actions';

/** `needs`: any of these is enough. `admin`: administrators only. Neither: everyone on the team. */
type Entry = NavItem & { needs?: Permission[]; admin?: boolean };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const [{ me, isAdmin, can }, stats, { brand }] = await Promise.all([getStaff(), api<Stats>('GET', '/admin/stats'), getContent()]);
  if (me.role !== 'ADMIN' && me.role !== 'OPS') redirect('/admin/login');

  const groups: { title?: string; items: Entry[] }[] = [
    { items: [{ href: '/admin', label: 'Dashboard', icon: 'today' }] },
    {
      title: 'Daily work',
      items: [
        { href: '/admin/verifications', label: 'Verifications', icon: 'verify', waiting: stats.pendingVerification, needs: ['verify'] },
        { href: '/admin/bookings', label: 'Bookings', icon: 'booking', waiting: stats.bookings.DISPUTED ?? 0, needs: ['work.view'] },
        { href: '/admin/complaints', label: 'Complaints', icon: 'complaint', waiting: stats.openComplaints, needs: ['complaints'] },
        { href: '/admin/jobs', label: 'Jobs', icon: 'job', needs: ['work.view'] },
        { href: '/admin/projects', label: 'Projects', icon: 'project', needs: ['work.view'] },
      ],
    },
    {
      title: 'People and shops',
      items: [
        { href: '/admin/users', label: 'People', icon: 'people', needs: ['people.view'] },
        { href: '/admin/shops', label: 'Shops', icon: 'shop', waiting: stats.pendingShops, needs: ['shops'] },
        { href: '/admin/orders', label: 'Material orders', icon: 'order', needs: ['shops', 'work.view'] },
        { href: '/admin/reviews', label: 'Reviews', icon: 'review', needs: ['reviews', 'work.view'] },
      ],
    },
    {
      title: 'Money',
      items: [
        { href: '/admin/payments', label: 'Payments', icon: 'money', needs: ['money.view'] },
        { href: '/admin/payments/online', label: 'In-app payments', icon: 'card', waiting: stats.refundsDue, needs: ['money.view'] },
        { href: '/admin/payments/settlements', label: 'Settlements', icon: 'settle', needs: ['money.view'] },
        { href: '/admin/referrals', label: 'Invitations', icon: 'invite', waiting: stats.referralsToPay, needs: ['money.view'] },
        { href: '/admin/reports', label: 'Reports', icon: 'report', needs: ['reports'] },
      ],
    },
    {
      title: 'Marketing',
      items: [
        { href: '/admin/promos', label: 'Discounts', icon: 'promo', needs: ['promos'] },
        { href: '/admin/announcements', label: 'Announcements', icon: 'megaphone', needs: ['announce'] },
        { href: '/admin/banners', label: 'Home banners', icon: 'picture', needs: ['content'] },
      ],
    },
    {
      title: 'App content',
      items: [
        { href: '/admin/wording', label: 'Wording', icon: 'words', needs: ['content'] },
        { href: '/admin/faqs', label: 'Help questions', icon: 'help', needs: ['content'] },
        { href: '/admin/pages', label: 'Pages', icon: 'page', needs: ['content'] },
        { href: '/admin/categories', label: 'Services', icon: 'service', needs: ['lists'] },
        { href: '/admin/lists', label: 'Lists', icon: 'list', needs: ['lists'] },
        { href: '/admin/branding', label: 'Branding and contact', icon: 'brand', needs: ['brand'] },
      ],
    },
    {
      title: 'Settings',
      items: [
        { href: '/admin/settings', label: 'Rules', icon: 'rules', needs: ['rules'] },
        { href: '/admin/settings/gateways', label: 'Payment gateways', icon: 'card', needs: ['integrations'] },
        { href: '/admin/settings/notifications', label: 'Notifications', icon: 'bell', needs: ['integrations'] },
        { href: '/admin/staff', label: 'Staff', icon: 'staff' },
        { href: '/admin/staff/roles', label: 'Staff roles', icon: 'role', admin: true },
        { href: '/admin/activity', label: 'Audit log', icon: 'log', needs: ['audit'] },
      ],
    },
  ];
  const allowed = groups
    .map((g) => ({ title: g.title, items: g.items.filter((i) => (i.admin ? isAdmin : !i.needs || can(...i.needs))).map(({ href, label, icon, waiting }) => ({ href, label, icon, waiting })) }))
    .filter((g) => g.items.length);

  return (
    <div className="lg:flex">
      <Sidebar groups={allowed} user={{ fullName: me.fullName, avatarUrl: me.avatarUrl, title: isAdmin ? 'Administrator' : (me.staffRole ?? 'No role yet') }} brand={{ name: brand.appName, logo: logoSrc(brand) }} logout={logout} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-5 md:px-7 md:py-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
