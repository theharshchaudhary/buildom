import { z } from 'zod';
import { ComplaintType, DocumentType, EXPENSE_KINDS, Locale, PROVIDER_TYPES } from './enums';
import { GATEWAYS } from './gateways';
import { listKeySchema } from './lists';
import { PricingModel } from './pricing';
import { promoCodeField } from './promos';

/**
 * Request schemas shared by the API (validation) and clients (forms).
 * Error messages are i18n keys; clients translate them.
 */

/** Nepal mobile numbers: 10 digits starting 96-98, optionally with +977. */
const NEPAL_MOBILE = /^(?:\+?977[- ]?)?(9[678]\d{8})$/;

export function normalizePhone(input: string): string | null {
  const m = input.replace(/[\s-]/g, '').match(NEPAL_MOBILE);
  return m ? `+977${m[1]}` : null;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'errors.phoneInvalid' });
      return z.NEVER;
    }
    return p;
  });

export const passwordSchema = z
  .string()
  .min(8, 'errors.passwordTooShort')
  .max(72, 'errors.passwordTooLong') // bcrypt limit
  .regex(/[A-Za-z]/, 'errors.passwordNeedsLetter')
  .regex(/\d/, 'errors.passwordNeedsDigit');

export const otpCodeSchema = z.string().regex(/^\d{6}$/, 'errors.otpInvalid');

export const localeSchema = z.enum([Locale.EN, Locale.NE]);

// ---------- auth ----------

/** Step 1 of sign-up: send an OTP to the phone. */
const referralCode = z
  .string()
  .trim()
  .toUpperCase()
  .max(20)
  .optional()
  .transform((v) => v || undefined);
export const signupStartSchema = z.object({ phone: phoneSchema, referralCode });

/** Step 2 of sign-up: verify the OTP and create the account. */
export const signupCompleteSchema = z.object({
  phone: phoneSchema,
  code: otpCodeSchema,
  fullName: z.string().trim().min(2, 'errors.nameTooShort').max(100),
  password: passwordSchema,
  role: z.enum(['CUSTOMER', 'WORKER', 'SUPPLIER']),
  locale: localeSchema.default('en'),
  referralCode,
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'errors.required'),
});

export const passwordResetStartSchema = z.object({ phone: phoneSchema });

export const passwordResetCompleteSchema = z.object({
  phone: phoneSchema,
  code: otpCodeSchema,
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'errors.required'),
  newPassword: passwordSchema,
});

export const refreshSchema = z.object({ refreshToken: z.string().min(1) });

const pushTokenField = z.string().trim().min(20).max(4096);
/** Logging out also stops notifications on that phone. */
export const logoutSchema = refreshSchema.extend({ pushToken: pushTokenField.optional() });
export const pushTokenSchema = z.object({ token: pushTokenField });

const email = z.string().trim().toLowerCase().max(200).email('errors.emailInvalid');
export const emailStartSchema = z.object({ email });
export const emailConfirmSchema = z.object({ email, code: otpCodeSchema });

// ---------- profile / addresses ----------

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: email.optional().nullable(),
  emailUpdates: z.boolean().optional(),
  locale: localeSchema.optional(),
});

/** Location can come from GPS (lat/lng), a typed address, or both. */
export const addressSchema = z
  .object({
    label: z.string().trim().min(1).max(40), // "Home", "Site 2"…
    line1: z.string().trim().min(3, 'errors.addressTooShort').max(200),
    area: z.string().trim().max(100).optional(),
    city: z.string().trim().min(2).max(60),
    landmark: z.string().trim().max(120).optional(),
    lat: latitude.optional(),
    lng: longitude.optional(),
    isDefault: z.boolean().optional(),
  })
  .refine((a) => (a.lat === undefined) === (a.lng === undefined), {
    message: 'errors.latLngPair',
    path: ['lat'],
  });

// ---------- worker profile ----------

const workHour = z.number().int().min(0).max(24);

export const workerProfileSchema = z.object({
  /** Left out by older app versions, which means unchanged. */
  providerType: z.enum(PROVIDER_TYPES).optional(),
  companyName: z.string().trim().min(2).max(100).nullable().optional(),
  teamSize: z.number().int().min(1).max(5000).nullable().optional(),
  licenseNo: z.string().trim().min(2).max(60).nullable().optional(),
  bio: z.string().trim().max(1000).optional(),
  dateOfBirth: z.coerce.date().optional(),
  experienceYears: z.number().int().min(0).max(60),
  categoryIds: z.array(z.string().min(1)).min(1, 'errors.pickOneSkill').max(10),
  specializations: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  /** Provider-set expected rate in NPR. Who sets prices is still undecided. */
  hourlyRate: z.number().int().min(0).max(100_000).optional(),
  city: z.string().trim().min(2).max(60),
  baseLat: latitude.optional(),
  baseLng: longitude.optional(),
  serviceRadiusKm: z.number().int().min(1).max(100).default(10),
  isAvailable: z.boolean().default(true),
  halfDayRate: z.number().int().min(1).max(1_000_000).nullable().optional(),
  fullDayRate: z.number().int().min(1).max(1_000_000).nullable().optional(),
  acceptsEmergency: z.boolean().optional(),
  /** Nepal time. 0 = Sunday. Left out means unchanged. */
  workDays: z.array(z.number().int().min(0).max(6)).min(1, 'errors.pickWorkDay').max(7).optional(),
  workStartHour: workHour.optional(),
  workEndHour: workHour.optional(),
}).refine((w) => w.workStartHour === undefined || w.workEndHour === undefined || w.workStartHour < w.workEndHour, {
  message: 'errors.workHours',
  path: ['workEndHour'],
});

export const portfolioItemSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  categoryId: z.string().optional(),
});

export const verificationDocumentSchema = z.object({
  type: z.nativeEnum(DocumentType),
});

// ---------- search ----------

export const providerSearchSchema = z.object({
  type: z.enum(PROVIDER_TYPES).optional(),
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(200).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  minExperience: z.coerce.number().int().min(0).optional(),
  maxRate: z.coerce.number().int().min(0).optional(),
  availableOnly: z.coerce.boolean().optional(),
  verifiedOnly: z.coerce.boolean().optional(),
  sort: z.enum(['best', 'rating', 'distance', 'price', 'experience']).default('best'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

// ---------- jobs, quotes, bookings ----------

const jobBaseSchema = z.object({
    categoryId: z.string().min(1),
    title: z.string().trim().min(5, 'errors.titleTooShort').max(120),
    description: z.string().trim().min(10, 'errors.descriptionTooShort').max(3000),
    addressId: z.string().optional(),
    addressText: z.string().trim().max(250).optional(),
    lat: latitude.optional(),
    lng: longitude.optional(),
    preferredDate: z.coerce.date().optional(),
    preferredTimeSlot: z.enum(['MORNING', 'AFTERNOON', 'EVENING', 'ANY']).default('ANY'),
    estimatedDuration: z.string().trim().max(60).optional(),
    budgetMin: z.number().int().min(0).optional(),
    budgetMax: z.number().int().min(0).optional(),
    /** One of the customer's own projects. */
    projectId: z.string().optional(),
    /** Direct request to one provider instead of an open posting. */
    targetWorkerId: z.string().optional(),
  });

type JobLocation = { addressId?: string; addressText?: string; lat?: number; lng?: number };
const hasLocation = (j: JobLocation) =>
  Boolean(j.addressId || j.addressText || (j.lat !== undefined && j.lng !== undefined));

export const createJobSchema = jobBaseSchema
  .refine(hasLocation, { message: 'errors.locationRequired', path: ['addressText'] })
  .refine(
    (j) => j.budgetMin === undefined || j.budgetMax === undefined || j.budgetMin <= j.budgetMax,
    { message: 'errors.budgetRange', path: ['budgetMax'] },
  );

/** One quote per provider. Its price can change while the job is open (priceChangeSchema). */
export const createQuoteSchema = z.object({
  amount: z.number().int().min(1).max(100_000_000),
  message: z.string().trim().max(1000).optional(),
  estimatedDuration: z.string().trim().max(60).optional(),
  validUntil: z.coerce.date().optional(),
});

/** Book directly from a provider profile (no posting first). */
export const directBookingSchema = jobBaseSchema
  .extend({
    targetWorkerId: z.string().min(1),
    scheduledAt: z.coerce.date(),
    pricingModel: z.nativeEnum(PricingModel).default('FIXED'),
    hours: z.number().int().min(1).max(12).optional(),
    /** "Come now": skips working hours and gives the worker minutes, not hours, to answer. */
    isEmergency: z.boolean().default(false),
    promoCode: promoCodeField.optional(),
  })
  .refine(hasLocation, { message: 'errors.locationRequired', path: ['addressText'] })
  .refine((b) => b.pricingModel !== 'HOURLY' || b.hours !== undefined, { message: 'errors.required', path: ['hours'] });

const rupees = z.number().int().min(1, 'errors.required').max(100_000_000);
export const paymentSchema = z.object({
  amount: rupees,
  /** A key from the payment methods list. */
  method: listKeySchema,
  reference: z.string().trim().max(80).optional(),
  /** Which stage it is for, on bookings paid in stages. */
  milestoneId: z.string().optional(),
});
export const priceChangeSchema = z.object({ amount: rupees, reason: z.string().trim().max(500).optional() });

// ---------- projects ----------

const longName = z.string().trim().min(2, 'errors.titleTooShort').max(120);
export const createProjectSchema = z.object({
  name: longName,
  type: listKeySchema,
  addressText: z.string().trim().max(250).optional(),
  areaSqft: z.number().int().min(1).max(1_000_000).optional(),
  budget: z.number().int().min(1).max(2_000_000_000).optional(),
});
export const updateProjectSchema = z.object({
  name: longName.optional(),
  status: z.enum(['PLANNING', 'ACTIVE', 'DONE']).optional(),
  budget: z.number().int().min(1).max(2_000_000_000).nullable().optional(),
});
export const projectStageSchema = z.object({ name: longName, done: z.boolean() });
export const projectItemSchema = z
  .object({
    kind: z.enum(EXPENSE_KINDS),
    name: longName,
    unit: z.string().trim().min(1, 'errors.required').max(20),
    quantity: z.number().positive('errors.required').max(10_000_000),
    rate: rupees,
  })
  .refine((i) => i.quantity * i.rate <= 2_000_000_000, { message: 'errors.tooLarge', path: ['quantity'] });
export const projectExpenseSchema = z.object({ kind: z.enum(EXPENSE_KINDS), title: longName, amount: rupees });

// ---------- building materials ----------

export const shopSchema = z.object({
  name: longName,
  about: z.string().trim().max(1000).optional(),
  /** PAN or VAT registration, checked by staff. Nine digits. */
  panNo: z.string().trim().regex(/^\d{9}$/, 'errors.panInvalid'),
  city: z.string().trim().min(2, 'errors.required').max(60),
  addressText: z.string().trim().min(3, 'errors.addressTooShort').max(250),
  lat: latitude.optional(),
  lng: longitude.optional(),
  deliveryKm: z.number().int().min(1, 'errors.required').max(200),
  deliveryFee: z.number().int().min(0).max(1_000_000),
  /** Orders of at least this much are delivered free. */
  freeDeliveryFrom: z.number().int().min(1).max(100_000_000).nullable().optional(),
  isOpen: z.boolean().default(true),
}).refine((s) => (s.lat === undefined) === (s.lng === undefined), { message: 'errors.latLngPair', path: ['lat'] });

export const productSchema = z.object({
  category: listKeySchema,
  name: longName,
  description: z.string().trim().max(1000).optional(),
  unit: z.string().trim().min(1, 'errors.required').max(20),
  price: rupees,
  minQuantity: z.number().int().min(1, 'errors.required').max(100_000).default(1),
  inStock: z.boolean().default(true),
});

export const productSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: listKeySchema.optional(),
  sort: z.enum(['new', 'price']).default('new'),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(30),
});

export const createOrderSchema = z
  .object({
    shopId: z.string().min(1),
    items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(100_000) })).min(1).max(50),
    addressId: z.string().optional(),
    addressText: z.string().trim().max(250).optional(),
    lat: latitude.optional(),
    lng: longitude.optional(),
    projectId: z.string().optional(),
    note: z.string().trim().max(500).optional(),
    /** The total the buyer saw, so a price change in between is noticed. */
    expectedTotal: z.number().int().min(0),
    promoCode: promoCodeField.optional(),
  })
  .refine(hasLocation, { message: 'errors.locationRequired', path: ['addressText'] })
  .refine((o) => new Set(o.items.map((i) => i.productId)).size === o.items.length, { message: 'errors.required', path: ['items'] });

export const deliveryFeeFor = (shop: { deliveryFee: number; freeDeliveryFrom: number | null }, itemsTotal: number) =>
  shop.freeDeliveryFrom !== null && itemsTotal >= shop.freeDeliveryFrom ? 0 : shop.deliveryFee;

export const orderPaidSchema = z.object({ method: listKeySchema });

/** Pay a booking, one stage of it, or a material order inside the app. */
export const payOnlineSchema = z
  .object({
    gateway: z.enum(GATEWAYS),
    bookingId: z.string().optional(),
    milestoneId: z.string().optional(),
    orderId: z.string().optional(),
    /** Bookings only. Orders are always paid in full. */
    amount: rupees.optional(),
  })
  .refine((p) => !!p.bookingId !== !!p.orderId, { message: 'errors.required', path: ['bookingId'] })
  .refine((p) => !p.bookingId || p.amount !== undefined, { message: 'errors.required', path: ['amount'] });
export type PayOnlineInput = z.infer<typeof payOnlineSchema>;

export const messageSchema = z.object({ body: z.string().trim().min(1, 'errors.required').max(2000) });

export const bookingActionSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const reviewSchema = z.object({
  quality: z.number().int().min(1).max(5),
  timeliness: z.number().int().min(1).max(5),
  professionalism: z.number().int().min(1).max(5),
  communication: z.number().int().min(1).max(5),
  value: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const shopReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const complaintSchema = z.object({
  bookingId: z.string().optional(),
  type: z.nativeEnum(ComplaintType),
  subject: z.string().trim().min(5).max(120),
  description: z.string().trim().min(10).max(3000),
});

export type SignupStartInput = z.infer<typeof signupStartSchema>;
export type SignupCompleteInput = z.infer<typeof signupCompleteSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type WorkerProfileInput = z.infer<typeof workerProfileSchema>;
export type ProviderSearchInput = z.infer<typeof providerSearchSchema>;
export type CreateJobInput = z.infer<typeof createJobSchema>;
export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;
export type DirectBookingInput = z.infer<typeof directBookingSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ProjectItemInput = z.infer<typeof projectItemSchema>;
export type ProjectExpenseInput = z.infer<typeof projectExpenseSchema>;
export type ShopInput = z.infer<typeof shopSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type ProductSearchInput = z.infer<typeof productSearchSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
export type PriceChangeInput = z.infer<typeof priceChangeSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type ShopReviewInput = z.infer<typeof shopReviewSchema>;
export type ComplaintInput = z.infer<typeof complaintSchema>;
