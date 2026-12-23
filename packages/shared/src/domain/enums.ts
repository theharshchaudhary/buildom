/**
 * Domain enums shared by the API, mobile and web clients.
 * The string values match the Prisma enums in apps/api/prisma/schema.prisma.
 */

export const Role = {
  CUSTOMER: 'CUSTOMER',
  WORKER: 'WORKER',
  SUPPLIER: 'SUPPLIER', // sells building materials
  ADMIN: 'ADMIN',
  OPS: 'OPS', // operations / verification staff
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const AccountStatus = {
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  RESTRICTED: 'RESTRICTED',
} as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export const Locale = { EN: 'en', NE: 'ne' } as const;
export type Locale = (typeof Locale)[keyof typeof Locale];

export const OtpPurpose = {
  SIGNUP: 'SIGNUP',
  RESET_PASSWORD: 'RESET_PASSWORD',
  VERIFY_EMAIL: 'VERIFY_EMAIL',
} as const;
export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];

/** Verification levels from the requirements (section 5.2). */
export const VerificationLevel = {
  REGISTERED: 1,
  IDENTITY_VERIFIED: 2,
  SKILL_VERIFIED: 3,
  BUILDOM_TRUSTED: 4,
} as const;
export type VerificationLevel = (typeof VerificationLevel)[keyof typeof VerificationLevel];

/** Where a worker's verification review currently stands. */
export const VerificationStatus = {
  NOT_SUBMITTED: 'NOT_SUBMITTED',
  PENDING: 'PENDING',
  NEEDS_INFO: 'NEEDS_INFO',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

export const DocumentType = {
  CITIZENSHIP: 'CITIZENSHIP',
  NATIONAL_ID: 'NATIONAL_ID',
  PASSPORT: 'PASSPORT',
  DRIVING_LICENSE: 'DRIVING_LICENSE',
  SKILL_CERTIFICATE: 'SKILL_CERTIFICATE',
  REFERENCE_LETTER: 'REFERENCE_LETTER',
  PROFESSIONAL_LICENSE: 'PROFESSIONAL_LICENSE',
  BUSINESS_REGISTRATION: 'BUSINESS_REGISTRATION',
  OTHER: 'OTHER',
} as const;
export type DocumentType = (typeof DocumentType)[keyof typeof DocumentType];

export const PROVIDER_TYPES = ['INDIVIDUAL', 'CONTRACTOR', 'ENGINEER', 'ARCHITECT'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const PROJECT_TYPES = ['NEW_BUILD', 'RENOVATION', 'INTERIOR', 'OTHER'] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];
/** Stages a new project starts with. Keys are translated in the apps (project.stage.*). */
export const DEFAULT_STAGES: Record<ProjectType, string[]> = {
  NEW_BUILD: ['design', 'permit', 'foundation', 'structure', 'walls', 'services', 'finishing', 'handover'],
  RENOVATION: ['design', 'demolition', 'services', 'finishing', 'handover'],
  INTERIOR: ['design', 'services', 'finishing', 'handover'],
  OTHER: ['design', 'work', 'handover'],
};
export const EXPENSE_KINDS = ['MATERIAL', 'LABOUR', 'OTHER'] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];

export const PRODUCT_CATEGORIES = ['CEMENT', 'STEEL', 'BRICKS', 'SAND', 'TIMBER', 'ROOFING', 'TILES', 'PAINT', 'PLUMBING', 'ELECTRICAL', 'TOOLS', 'OTHER'] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

/** DRAFT: details not filled in yet. Products show to buyers only while APPROVED. */
export const SHOP_STATUSES = ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'] as const;
export type ShopStatus = (typeof SHOP_STATUSES)[number];

export const ORDER_STATUSES = ['PLACED', 'ACCEPTED', 'ON_THE_WAY', 'DELIVERED', 'REJECTED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
/** Friend signed up, friend finished a first job or order, reward paid, or turned down by staff. */
export const REFERRAL_STATUSES = ['JOINED', 'EARNED', 'PAID', 'REJECTED'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

/** Who can move a material order where. A paid order can no longer be called off. */
export const ORDER_ACTIONS = {
  ACCEPT: { from: ['PLACED'], to: 'ACCEPTED', by: 'SUPPLIER' },
  REJECT: { from: ['PLACED', 'ACCEPTED'], to: 'REJECTED', by: 'SUPPLIER' },
  SEND: { from: ['ACCEPTED'], to: 'ON_THE_WAY', by: 'SUPPLIER' },
  DELIVER: { from: ['ACCEPTED', 'ON_THE_WAY'], to: 'DELIVERED', by: 'SUPPLIER' },
  CANCEL: { from: ['PLACED', 'ACCEPTED'], to: 'CANCELLED', by: 'BUYER' },
} as const satisfies Record<string, { from: readonly OrderStatus[]; to: OrderStatus; by: 'SUPPLIER' | 'BUYER' }>;
export type OrderAction = keyof typeof ORDER_ACTIONS;

export const orderActionsFor = (o: { status: OrderStatus; paid: boolean }, by: 'SUPPLIER' | 'BUYER'): OrderAction[] =>
  (Object.keys(ORDER_ACTIONS) as OrderAction[]).filter((a) => {
    const rule = ORDER_ACTIONS[a];
    return rule.by === by && (rule.from as readonly OrderStatus[]).includes(o.status) && !(o.paid && (a === 'REJECT' || a === 'CANCEL'));
  });

export const DocumentStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
} as const;
export type DocumentStatus = (typeof DocumentStatus)[keyof typeof DocumentStatus];

/** A customer's service request / job posting. */
export const JobStatus = {
  OPEN: 'OPEN', // visible to matching providers, accepting quotes
  BOOKED: 'BOOKED', // a booking was created from it
  CLOSED: 'CLOSED', // completed or expired
  CANCELLED: 'CANCELLED',
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const QuoteStatus = {
  SUBMITTED: 'SUBMITTED',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  WITHDRAWN: 'WITHDRAWN',
  EXPIRED: 'EXPIRED',
} as const;
export type QuoteStatus = (typeof QuoteStatus)[keyof typeof QuoteStatus];

export const BookingStatus = {
  REQUESTED: 'REQUESTED', // waiting for the provider to approve
  CONFIRMED: 'CONFIRMED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED', // provider declined
  EXPIRED: 'EXPIRED', // provider did not respond in time
  CANCELLED: 'CANCELLED',
  DISPUTED: 'DISPUTED',
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export const ComplaintType = {
  POOR_QUALITY: 'POOR_QUALITY',
  MISCONDUCT: 'MISCONDUCT',
  PAYMENT: 'PAYMENT',
  DELAY: 'DELAY',
  CANCELLATION: 'CANCELLATION',
  OTHER: 'OTHER',
} as const;
export type ComplaintType = (typeof ComplaintType)[keyof typeof ComplaintType];

export const ComplaintStatus = {
  OPEN: 'OPEN',
  INVESTIGATING: 'INVESTIGATING',
  ESCALATED: 'ESCALATED',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
} as const;
export type ComplaintStatus = (typeof ComplaintStatus)[keyof typeof ComplaintStatus];
