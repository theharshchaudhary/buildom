import 'server-only';
import type { AppContent, Permission } from '@buildom/shared';
import { DEFAULT_BRAND } from '@buildom/shared';
import { cache } from 'react';
import { api } from './api';
import { API_URL } from './session';

export interface Me {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  role: string;
  /** The name of their staff role. Administrators have none. */
  staffRole?: string;
  permissions?: Permission[];
  avatarUrl: string | null;
  createdAt: string;
}

/** The signed-in staff member and what they may do. The API checks again; this only decides what to show. */
export const getStaff = cache(async () => {
  const me = await api<Me>('GET', '/me');
  const isAdmin = me.role === 'ADMIN';
  return { me, isAdmin, can: (...any: Permission[]) => isAdmin || any.some((p) => me.permissions?.includes(p)) };
});

/** What staff set up for the apps. The panel uses the same name, logo, colours and lists. */
export const getContent = cache(async (): Promise<AppContent> => {
  try {
    const res = await fetch(`${API_URL}/content`, { cache: 'no-store' });
    if (res.ok) return (await res.json()) as AppContent;
  } catch {
    // The page itself says when the API is down.
  }
  return { texts: { en: {}, ne: {} }, brand: DEFAULT_BRAND, lists: [], faqs: [], pages: [], banners: [], gateways: [], milestoneMinAmount: 0 };
});

/** The name of a payment method, material or project type. */
export async function listNames() {
  const { lists } = await getContent();
  const names = new Map(lists.map((l) => [`${l.list}.${l.key}`, l.nameEn]));
  return (list: 'MATERIAL' | 'PROJECT_TYPE' | 'PAYMENT_METHOD', key: string | null | undefined) => (key ? (names.get(`${list}.${key}`) ?? key.replace(/_/g, ' ').toLowerCase()) : '');
}
