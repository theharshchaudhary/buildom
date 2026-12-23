import { z } from 'zod';

/** Discounts paid for by Buildom: the worker or shop still gets the full price. */
export const PROMO_FOR = ['ALL', 'BOOKINGS', 'ORDERS'] as const;
export type PromoFor = (typeof PROMO_FOR)[number];

export interface PromoRule {
  kind: 'PERCENT' | 'FIXED';
  value: number;
  maxDiscount: number | null;
  minSpend: number;
}

/** What comes off a price, in whole rupees. 0 when the price is too low. At least Rs 1 is always left to pay. */
export function promoDiscount(p: PromoRule, amount: number): number {
  if (amount < p.minSpend) return 0;
  const raw = p.kind === 'PERCENT' ? Math.floor((amount * p.value) / 100) : p.value;
  return Math.max(0, Math.min(raw, p.maxDiscount ?? raw, amount - 1));
}

export const promoCodeField = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'errors.promoInvalid');
const optionalDate = z.coerce.date().nullable().default(null);
export const promoSchema = z
  .object({
    code: promoCodeField,
    nameEn: z.string().trim().min(2).max(80),
    nameNe: z.string().trim().min(1).max(80),
    kind: z.enum(['PERCENT', 'FIXED']),
    value: z.number().int().min(1).max(1_000_000),
    maxDiscount: z.number().int().min(1).max(10_000_000).nullable().default(null),
    minSpend: z.number().int().min(0).max(100_000_000).default(0),
    appliesTo: z.enum(PROMO_FOR),
    /** Given to everyone without typing a code, for a festival. */
    automatic: z.boolean(),
    /** Only for someone's first booking or order. */
    firstOnly: z.boolean(),
    startsAt: optionalDate,
    endsAt: optionalDate,
    totalLimit: z.number().int().min(1).max(10_000_000).nullable().default(null),
    perPerson: z.number().int().min(1).max(1000).nullable().default(1),
    active: z.boolean(),
  })
  .refine((p) => p.kind !== 'PERCENT' || p.value <= 100, { message: 'A percentage cannot be more than 100.', path: ['value'] })
  .refine((p) => !p.startsAt || !p.endsAt || p.startsAt < p.endsAt, { message: 'The end must be after the start.', path: ['endsAt'] });
export type PromoInput = z.infer<typeof promoSchema>;

export const promoCheckSchema = z.object({
  /** Left out to ask for a festival discount that needs no code. */
  code: promoCodeField.optional(),
  for: z.enum(['BOOKINGS', 'ORDERS']),
  amount: z.number().int().min(1).max(2_000_000_000),
});
export interface PromoQuote {
  code: string;
  nameEn: string;
  nameNe: string;
  discount: number;
}
