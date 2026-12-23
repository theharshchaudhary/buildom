import { z } from 'zod';

/**
 * Choices people pick from in the apps. Staff add, rename, reorder and hide them
 * in the admin panel. A key never changes once it is in use; the names do.
 */
export const LIST_KINDS = ['MATERIAL', 'PROJECT_TYPE', 'PAYMENT_METHOD'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export interface StageName {
  en: string;
  ne: string;
}
export interface ListItem {
  id: string;
  list: ListKind;
  key: string;
  nameEn: string;
  nameNe: string;
  /** Ionicons name. */
  icon: string;
  active: boolean;
  sortOrder: number;
  /** Project types only: the stages a new project starts with. */
  stages: StageName[];
}

export const LIST_INFO: Record<ListKind, { title: string; one: string; hint: string }> = {
  MATERIAL: { title: 'Material categories', one: 'category', hint: 'What shops can sell, and the filters buyers see.' },
  PROJECT_TYPE: { title: 'Project types', one: 'project type', hint: 'What a customer can plan, and the stages each project starts with.' },
  PAYMENT_METHOD: { title: 'Payment methods', one: 'payment method', hint: 'How people can say they paid each other. Paying inside the app is set up under Payment gateways.' },
};

/** Keys look like NEW_BUILD. */
export const listKeySchema = z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/, 'errors.required');
export const listKeyFrom = (name: string) => {
  const key = name.toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  return /^[A-Z]/.test(key) ? key : `X_${key}`.slice(0, 40);
};

const name = z.string().trim().min(1, 'errors.required').max(60);
export const listItemSchema = z.object({
  nameEn: name,
  nameNe: name,
  icon: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, 'errors.required'),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(100_000),
  stages: z.array(z.object({ en: z.string().trim().min(1).max(120), ne: z.string().trim().min(1).max(120) })).max(40).default([]),
});
export type ListItemInput = z.infer<typeof listItemSchema>;

/** Icons offered in the panel. Any other Ionicons name also works. */
export const ICON_CHOICES = [
  'construct-outline', 'hammer-outline', 'build-outline', 'cube-outline', 'layers-outline', 'grid-outline', 'apps-outline', 'reorder-three-outline',
  'home-outline', 'business-outline', 'storefront-outline', 'leaf-outline', 'water-outline', 'flash-outline', 'flame-outline', 'snow-outline',
  'color-palette-outline', 'brush-outline', 'color-fill-outline', 'bed-outline', 'bulb-outline', 'tv-outline', 'hardware-chip-outline', 'shield-outline',
  'key-outline', 'trash-outline', 'car-outline', 'bus-outline', 'sunny-outline', 'thermometer-outline', 'cash-outline', 'card-outline', 'phone-portrait-outline',
  'wallet-outline', 'swap-horizontal-outline', 'easel-outline', 'calculator-outline', 'map-outline', 'ellipsis-horizontal',
] as const;
