'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';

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

const row = 'flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium';
const REMEMBER = 'closed-groups';

function Waiting({ n }: { n: number }) {
  return n > 0 ? (
    <span className="min-w-6 rounded-full bg-hivis px-1.5 text-center text-[13px] font-semibold text-navy-900">
      {n}
      <span className="sr-only"> waiting</span>
    </span>
  ) : null;
}

/** Below lg it is a drawer behind a menu button; from lg up it is always there. Groups fold, and stay how they were left. */
export function Sidebar({ groups, user, brand, logout }: { groups: NavGroup[]; user: { fullName: string; avatarUrl: string | null; title: string }; brand: { name: string; logo: string }; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const under = (href: string) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
  // Some pages sit below another entry's address: only the closest one lights up.
  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  const isActive = (href: string) => under(href) && !hrefs.some((h) => h.length > href.length && under(h));
  const anyWaiting = groups.some((g) => g.items.some((i) => i.waiting));

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(REMEMBER) ?? '[]');
      // Only the browser knows this, so it can't be part of the first render.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(saved)) setClosed(saved.filter((x) => typeof x === 'string'));
    } catch {
      // Private mode, or something else wrote here. Everything stays open.
    }
  }, []);
  const fold = (title: string) => {
    const next = closed.includes(title) ? closed.filter((t) => t !== title) : [...closed, title];
    setClosed(next);
    try {
      localStorage.setItem(REMEMBER, JSON.stringify(next));
    } catch {
      // Not remembered, still works.
    }
  };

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
    const wide = window.matchMedia('(min-width: 64rem)');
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

  const link = (item: NavItem) => {
    const active = isActive(item.href);
    return (
      <li key={item.href}>
        <Link href={item.href} onClick={() => setOpen(false)} aria-current={active ? 'page' : undefined} className={`${row} ${active ? 'bg-navy-700 text-white' : 'text-ink hover:bg-navy-50 hover:text-navy-700'}`}>
          <Icon name={item.icon} />
          <span className="flex-1">{item.label}</span>
          <Waiting n={item.waiting ?? 0} />
        </Link>
      </li>
    );
  };

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-rule bg-white px-3 py-2 lg:hidden">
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
          <Logo src={brand.logo} className="size-9" />
          <span className="font-[family-name:var(--font-display)] font-semibold text-navy-900">{brand.name}</span>
        </Link>
      </div>

      <div
        aria-hidden
        onClick={close}
        className={`fixed inset-0 z-40 bg-navy-900/50 transition-opacity motion-reduce:transition-none lg:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      <aside
        id="sidenav"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-rule bg-white transition-[translate,visibility] duration-200 motion-reduce:transition-none ${
          open ? 'visible translate-x-0 shadow-xl' : 'invisible -translate-x-full'
        } lg:visible lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-64 lg:shrink-0 lg:translate-x-0 lg:shadow-none`}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <Link href="/admin" onClick={() => setOpen(false)} className="flex min-w-0 items-center gap-3">
            <Logo src={brand.logo} />
            <span className="truncate font-[family-name:var(--font-display)] text-lg font-semibold text-navy-900">{brand.name}</span>
          </Link>
          <button ref={closeButton} type="button" onClick={close} aria-label="Close navigation" className="grid size-11 place-items-center rounded-lg text-ink-muted hover:bg-navy-50 lg:hidden">
            <Icon name="close" className="size-6" />
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 space-y-2 overflow-y-auto px-3 py-2">
          {groups.map((group, i) => {
            if (!group.title) return <ul key={i}>{group.items.map(link)}</ul>;
            const title = group.title;
            const folded = closed.includes(title) && !group.items.some((x) => isActive(x.href));
            return (
              <div key={title}>
                <button
                  type="button"
                  aria-expanded={!folded}
                  aria-controls={`nav-${i}`}
                  onClick={() => fold(title)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[13px] font-semibold text-ink-muted hover:text-navy-700"
                >
                  <span className="flex-1">{title}</span>
                  {folded ? <Waiting n={group.items.reduce((s, x) => s + (x.waiting ?? 0), 0)} /> : null}
                  <Icon name="down" className={`size-4 transition-transform motion-reduce:transition-none ${folded ? '-rotate-90' : ''}`} />
                </button>
                <ul id={`nav-${i}`} hidden={folded} className="space-y-0.5">
                  {group.items.map(link)}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-rule px-3 py-3">
          <Link
            href="/admin/profile"
            onClick={() => setOpen(false)}
            aria-current={isActive('/admin/profile') ? 'page' : undefined}
            className={`mb-0.5 flex items-center gap-3 rounded-lg p-2 ${isActive('/admin/profile') ? 'bg-navy-700 text-white' : 'hover:bg-navy-50'}`}
          >
            <Avatar name={user.fullName} url={user.avatarUrl} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-semibold">{user.fullName}</span>
              <span className={`block truncate text-[13px] ${isActive('/admin/profile') ? 'text-navy-100' : 'text-ink-muted'}`}>{user.title}</span>
            </span>
          </Link>
          <form action={logout}>
            <button type="submit" className={`w-full text-ink hover:bg-bad-soft hover:text-bad ${row}`}>
              <Icon name="logout" />
              Log out
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
