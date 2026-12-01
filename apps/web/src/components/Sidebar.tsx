'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

export interface NavItem {
  href: string;
  label: string;
  /** Items waiting on staff. Shown on hi-vis when above zero. */
  waiting?: number;
}

export function Sidebar({ items, user, logout }: { items: NavItem[]; user: { fullName: string; role: string }; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

  return (
    <>
      {/* Small screens: top bar with a menu button */}
      <div className="flex items-center justify-between bg-navy-700 px-4 py-3 text-white lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={32} height={32} className="rounded-full bg-white" />
          <span className="font-[family-name:var(--font-display)] font-semibold">Buildom</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="sidenav"
          className="rounded-md px-3 py-1.5 font-semibold hover:bg-navy-800"
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      <aside
        id="sidenav"
        className={`${open ? 'block' : 'hidden'} bg-navy-700 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:flex-col`}
      >
        <Link href="/admin" className="hidden items-center gap-3 px-6 pt-6 pb-8 lg:flex">
          <Image src="/logo.png" alt="" width={40} height={40} className="rounded-full bg-white" priority />
          <span>
            <span className="block font-[family-name:var(--font-display)] text-lg font-semibold leading-tight">Buildom</span>
            <span className="block text-[13px] text-navy-200">Operations</span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex-1 px-3 py-2 lg:py-0">
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = isActive(item.href);
              const waiting = item.waiting ?? 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between rounded-md px-3 py-2 text-[15px] font-medium ${
                      active ? 'bg-white text-navy-800' : 'text-navy-50 hover:bg-navy-800'
                    }`}
                  >
                    {item.label}
                    {waiting > 0 ? (
                      <span
                        className="min-w-6 rounded-full bg-hivis px-1.5 text-center text-[13px] font-semibold text-white"
                        aria-label={`${waiting} waiting`}
                      >
                        {waiting}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-navy-500/40 px-6 py-4">
          <p className="truncate font-medium">{user.fullName}</p>
          <p className="text-[13px] text-navy-200">{user.role === 'ADMIN' ? 'Administrator' : 'Operations staff'}</p>
          <form action={logout}>
            <button type="submit" className="mt-2 text-[14px] font-medium text-navy-100 underline-offset-2 hover:underline">
              Log out
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
