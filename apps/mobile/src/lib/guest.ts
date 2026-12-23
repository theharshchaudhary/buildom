import { router, type Href } from 'expo-router';
import { useCallback } from 'react';
import { useAuth } from './auth';

/** Screens that belong to someone. Everything else can be looked at without an account. */
const PRIVATE = ['addresses', 'book', 'booking', 'change-password', 'chat', 'checkout', 'edit-profile', 'invite', 'job', 'my-quotes', 'notifications', 'order-chat', 'orders', 'portfolio', 'post-job', 'product', 'projects', 'receipt', 'saved', 'shop-profile', 'verification', 'work-profile'];

const pathOf = (href: Href) => (typeof href === 'string' ? href : href.pathname);
const firstPart = (href: Href) => pathOf(href).split(/[/?]/)[1] ?? '';
export const isPrivate = (href: Href) => PRIVATE.includes(firstPart(href));

/** Where a guest was heading when we asked them to sign in. */
let waiting: Href | null = null;
export const setWaiting = (href: Href | null) => {
  waiting = href;
};
export const takeWaiting = () => {
  const href = waiting;
  waiting = null;
  return href;
};
/** Why we are asking, for the heading: a key under `guest.why`. */
export const waitingReason = () => {
  const part = waiting ? firstPart(waiting) : '';
  if (part === 'book' || part === 'checkout' || part === 'projects' || part === 'post-job') return part;
  if (part === 'provider' || part === 'shop') return 'save';
  return 'other';
};

/** Opens a screen; a guest is asked to sign in first when it needs an account, then taken there. */
export function useGo() {
  const { user } = useAuth();
  return useCallback(
    (href: Href) => {
      if (user || !isPrivate(href)) return router.push(href);
      setWaiting(href);
      router.push('/join');
    },
    [user],
  );
}

/** Asks a guest to sign in; `back` is where they return to. */
export const askToJoin = (back: Href | null = null) => {
  setWaiting(back);
  router.push('/join');
};
