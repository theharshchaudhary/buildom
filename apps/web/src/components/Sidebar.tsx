'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

/** 24px stroke icons, drawn to one weight. */
const ICONS = {
  today: 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6',
  verify: 'M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.500 7-10V6zM9 12l2 2 4-4',
  complaint: 'M4 5h16v11H10l-5 4v-4H4zM12 8v3M12 13.500v.01',
  booking: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500',
  service: 'M14 6a4.500 4.500 0 0 1 6-1l-3 3 .5 2.500L20 11l2-2a4.500 4.500 0 0 1-6 5l-7 7-3-3 7-7a4.500 4.500 0 0 1 1-5M6 4 3 7l4 4',
  rules: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  log: 'M12 7v5l3 2M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4',
} as const;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  /** Items waiting on staff. Shown on hi-vis when above zero. */
  waiting?: number;
}
export interface NavGroup {
  title?: string;
  items: NavItem[];
}

export function Sidebar({ groups, user, logout }: { groups: NavGroup[]; user: { fullName: string; role: string }; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

  return (
    <>
      {/* Small screens: top bar with a menu button */}
      <div className="flex items-center justify-between border-b border-rule bg-white px-5 py-2.5 lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={36} height={36} />
          <span className="font-[family-name:var(--font-display)] font-semibold text-navy-900">Buildom</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="sidenav"
          className="rounded-md px-3 py-1.5 font-semibold text-navy-700 hover:bg-navy-50"
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      <aside
        id="sidenav"
        className={`${open ? 'block' : 'hidden'} border-b border-rule bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0`}
      >
        <Link href="/admin" className="hidden items-center gap-3 px-5 pt-5 pb-4 lg:flex">
          <Image src="/logo.png" alt="" width={48} height={48} priority />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold text-navy-900">Buildom</span>
        </Link>

        <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
          {groups.map((group, i) => (
            <div key={group.title ?? i}>
              {group.title ? <p className="px-3 pb-1 text-[13px] text-ink-muted">{group.title}</p> : null}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  const waiting = item.waiting ?? 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-md px-3 py-2 text-[15px] font-medium ${
                          active ? 'bg-navy-700 text-white' : 'text-ink hover:bg-navy-50 hover:text-navy-700'
                        }`}
                      >
                        <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                          <path d={ICONS[item.icon]} />
                        </svg>
                        <span className="flex-1">{item.label}</span>
                        {waiting > 0 ? (
                          <span className="min-w-6 rounded-full bg-hivis px-1.5 text-center text-[13px] font-semibold text-navy-900">
                            {waiting}
                            <span className="sr-only"> waiting</span>
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-rule px-6 py-4">
          <p className="truncate font-semibold">{user.fullName}</p>
          <p className="text-[13px] text-ink-muted">{user.role === 'ADMIN' ? 'Administrator' : 'Operations staff'}</p>
          <div className="mt-2 flex gap-4 text-[14px] font-medium text-navy-700">
            <Link href="/admin/password" onClick={() => setOpen(false)} className="hover:underline">
              Password
            </Link>
            <form action={logout}>
              <button type="submit" className="hover:underline">
                Log out
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
