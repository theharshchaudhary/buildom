import { z } from 'zod';
import { HEX } from '../theme/brand';
import type { Gateway } from './gateways';
import type { ListItem } from './lists';

/** Everything staff write for the apps in the admin panel. */

export const AUDIENCES = ['ALL', 'CUSTOMER', 'WORKER', 'SUPPLIER'] as const;
export type Audience = (typeof AUDIENCES)[number];

const short = (max: number) => z.string().trim().min(1, 'errors.required').max(max);
const optionalDate = z.coerce.date().nullable().default(null);

export const faqSchema = z.object({
  questionEn: short(200),
  questionNe: short(200),
  answerEn: short(3000),
  answerNe: short(3000),
  audience: z.enum(AUDIENCES),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(100_000),
});
export type FaqInput = z.infer<typeof faqSchema>;

export const pageSchema = z.object({
  titleEn: short(100),
  titleNe: short(100),
  bodyEn: z.string().trim().max(60_000),
  bodyNe: z.string().trim().max(60_000),
  published: z.boolean(),
});
export type PageInput = z.infer<typeof pageSchema>;
export const pageSlugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/);
/** Always there, because the app and the app stores need them. */
export const CORE_PAGES = ['terms', 'privacy', 'about'] as const;

/** Screens a banner can open. Anything else must be a web address. */
export const BANNER_LINKS = [
  { value: '', label: 'Nothing, it is only for reading' },
  { value: '/post-job', label: 'Post a job' },
  { value: '/search', label: 'Find workers' },
  { value: '/materials', label: 'Building materials' },
  { value: '/projects', label: 'My projects' },
  { value: '/invite', label: 'Invite friends' },
  { value: '/support', label: 'Help and support' },
] as const;
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => BANNER_LINKS.some((l) => l.value === v) || /^\/page\/[a-z0-9-]{2,40}$/.test(v) || /^https:\/\/[^\s]+$/.test(v), { message: 'Use one of the screens, or a web address starting with https://' });

export const bannerSchema = z
  .object({
    titleEn: short(80),
    titleNe: short(80),
    textEn: z.string().trim().max(200),
    textNe: z.string().trim().max(200),
    link,
    audience: z.enum(AUDIENCES),
    startsAt: optionalDate,
    endsAt: optionalDate,
    active: z.boolean(),
    sortOrder: z.number().int().min(0).max(100_000),
  })
  .refine((b) => !b.startsAt || !b.endsAt || b.startsAt < b.endsAt, { message: 'The end must be after the start.', path: ['endsAt'] });
export type BannerInput = z.infer<typeof bannerSchema>;

export const announcementSchema = z.object({
  titleEn: short(80),
  titleNe: short(80),
  bodyEn: short(500),
  bodyNe: short(500),
  audience: z.enum(AUDIENCES),
  city: z.string().trim().max(60).default(''),
  push: z.boolean(),
  sms: z.boolean(),
  email: z.boolean(),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export const textOverrideSchema = z.object({
  key: z.string().min(3).max(120),
  en: z.string().trim().max(1000).nullable(),
  ne: z.string().trim().max(1000).nullable(),
});

const phoneLike = z.string().trim().max(20).regex(/^$|^\+?[\d\s-]{6,20}$/, 'Enter a phone number.');
export const brandSchema = z.object({
  appName: short(30),
  appNameNe: short(30),
  taglineEn: z.string().trim().max(80),
  taglineNe: z.string().trim().max(80),
  primary: z.string().regex(HEX, 'Pick a colour.'),
  accent: z.string().regex(HEX, 'Pick a colour.'),
  phone: phoneLike,
  whatsapp: phoneLike,
  email: z.string().trim().max(200).email('Enter an email address.').or(z.literal('')),
  address: z.string().trim().max(200),
  hoursEn: z.string().trim().max(100),
  hoursNe: z.string().trim().max(100),
  facebook: z.string().trim().max(300).regex(/^$|^https:\/\//, 'Start with https://'),
});
export type BrandInput = z.infer<typeof brandSchema>;
export interface Brand extends BrandInput {
  logoUrl: string | null;
}
export const DEFAULT_BRAND: Brand = {
  appName: 'Buildom',
  appNameNe: 'बिल्डम',
  taglineEn: 'Build Better Together',
  taglineNe: 'सँगै राम्रो निर्माण',
  primary: '#022F73',
  accent: '#FE7000',
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  hoursEn: '',
  hoursNe: '',
  facebook: '',
  logoUrl: null,
};

export interface BannerCard {
  id: string;
  titleEn: string;
  titleNe: string;
  textEn: string;
  textNe: string;
  link: string;
  imageUrl: string | null;
  audience: Audience;
}

/** GET /content: what the app needs to look and read the way staff set it up. */
export interface AppContent {
  texts: { en: Record<string, string>; ne: Record<string, string> };
  brand: Brand;
  lists: Pick<ListItem, 'list' | 'key' | 'nameEn' | 'nameNe' | 'icon' | 'active'>[];
  faqs: { id: string; questionEn: string; questionNe: string; answerEn: string; answerNe: string; audience: Audience }[];
  pages: { slug: string; titleEn: string; titleNe: string }[];
  banners: BannerCard[];
  gateways: { key: Gateway; label: string; test: boolean; minAmount: number }[];
  milestoneMinAmount: number;
}

export interface PageBlock {
  kind: 'heading' | 'text' | 'bullet';
  text: string;
}
/** How staff write a page: "# " starts a heading, "- " a bullet, and an empty line a new paragraph. */
export function pageBlocks(body: string): PageBlock[] {
  const out: PageBlock[] = [];
  let open = false;
  for (const raw of body.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const mark = /^(#{1,3}|[-*•])\s+(.+)$/.exec(line);
    if (!line) open = false;
    else if (mark) {
      out.push({ kind: mark[1][0] === '#' ? 'heading' : 'bullet', text: mark[2] });
      open = false;
    } else if (open) out[out.length - 1].text += `\n${line}`;
    else {
      out.push({ kind: 'text', text: line });
      open = true;
    }
  }
  return out;
}
