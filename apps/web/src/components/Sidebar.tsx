'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Items waiting on staff. Shown on hi-vis when above zero. */
  waiting?: number;
}
export interface NavGroup {
  title?: string;
  items: NavItem[];
}

// Phones: a drawer that slides in. Tablets (md): a slim rail of icons. Desktop (lg): full width.
// Text is therefore shown in the drawer and on desktop, and hidden only on the rail.
const railHidden = 'md:max-lg:sr-only';
const row = 'flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium md:max-lg:justify-center md:max-lg:px-0';

export function Sidebar({ groups, user, logout }: { groups: NavGroup[]; user: { fullName: string; avatarUrl: string | null }; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const under = (href: string) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
  // Settings has pages below it with their own entries: only the closest one lights up.
  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  const isActive = (href: string) => under(href) && !hrefs.some((h) => h.length > href.length && under(h));
  const anyWaiting = groups.some((g) => g.items.some((i) => i.waiting));

  const close = () => {
    setOpen(false);
    openButton.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        openButton.current?.focus();
      }
    };
    // Turning a phone sideways can cross into the rail layout, where there is no drawer.
    const wide = window.matchMedia('(min-width: 48rem)');
    const onWide = () => wide.matches && setOpen(false);
    document.addEventListener('keydown', onKey);
    wide.addEventListener('change', onWide);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', onWide);
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-rule bg-white px-3 py-2 md:hidden">
        <button
          ref={openButton}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="sidenav"
          aria-label="Open navigation"
          className="relative grid size-11 place-items-center rounded-lg text-navy-900 hover:bg-navy-50"
        >
          <Icon name="menu" className="size-6" />
          {anyWaiting ? <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-white bg-hivis" /> : null}
        </button>
        <Link href="/admin" className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={36} height={36} />
          <span className="font-[family-name:var(--font-display)] font-semibold text-navy-900">Buildom</span>
        </Link>
      </div>

      <div
        aria-hidden
        onClick={close}
        className={`fixed inset-0 z-40 bg-navy-900/50 transition-opacity motion-reduce:transition-none md:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      <aside
        id="sidenav"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-rule bg-white transition-[translate,visibility] duration-200 motion-reduce:transition-none ${
          open ? 'visible translate-x-0 shadow-xl' : 'invisible -translate-x-full'
        } md:visible md:sticky md:top-0 md:z-auto md:h-dvh md:w-18 md:shrink-0 md:translate-x-0 md:shadow-none lg:w-60`}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 md:max-lg:justify-center md:max-lg:px-0">
          <Link href="/admin" onClick={() => setOpen(false)} title="Buildom" className="flex items-center gap-3">
            <Image src="/logo.png" alt="" width={46} height={46} priority />
            <span className={`font-[family-name:var(--font-display)] text-lg font-semibold text-navy-900 ${railHidden}`}>Buildom</span>
          </Link>
          <button ref={closeButton} type="button" onClick={close} aria-label="Close navigation" className="grid size-11 place-items-center rounded-lg text-ink-muted hover:bg-navy-50 md:hidden">
            <Icon name="close" className="size-6" />
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 py-2 md:max-lg:space-y-3">
          {groups.map((group, i) => (
            <div key={group.title ?? i} className={i > 0 ? 'md:max-lg:border-t md:max-lg:border-rule md:max-lg:pt-3' : ''}>
              {group.title ? <p className={`px-3 pb-1 text-[13px] text-ink-muted ${railHidden}`}>{group.title}</p> : null}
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
                        title={item.label}
                        className={`relative ${row} ${active ? 'bg-navy-700 text-white' : 'text-ink hover:bg-navy-50 hover:text-navy-700'}`}
                      >
                        <Icon name={item.icon} />
                        <span className={`flex-1 ${railHidden}`}>{item.label}</span>
                        {waiting > 0 ? (
                          <span className="min-w-6 rounded-full bg-hivis px-1.5 text-center text-[13px] font-semibold text-navy-900 md:max-lg:absolute md:max-lg:top-0.5 md:max-lg:right-0 md:max-lg:min-w-5 md:max-lg:px-1 md:max-lg:text-[11px]">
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

        <div className="border-t border-rule px-3 py-3">
          <Link
            href="/admin/profile"
            onClick={() => setOpen(false)}
            title="My profile"
            aria-current={isActive('/admin/profile') ? 'page' : undefined}
            className={`mb-0.5 flex items-center gap-3 rounded-lg p-2 md:max-lg:justify-center ${isActive('/admin/profile') ? 'bg-navy-700 text-white' : 'hover:bg-navy-50'}`}
          >
            <Avatar name={user.fullName} url={user.avatarUrl} />
            <span className={`min-w-0 leading-tight ${railHidden}`}>
              <span className="block truncate font-semibold">{user.fullName}</span>
              <span className={`text-[13px] ${isActive('/admin/profile') ? 'text-navy-100' : 'text-ink-muted'}`}>My profile</span>
            </span>
          </Link>
          <form action={logout}>
            <button type="submit" title="Log out" className={`w-full text-ink hover:bg-bad-soft hover:text-bad ${row}`}>
              <Icon name="logout" />
              <span className={railHidden}>Log out</span>
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
