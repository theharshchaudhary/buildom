import type { BookingAction, BookingStatus, ComplaintStatus, ComplaintType, OnlineStatus, OrderStatus, ShopStatus } from '@buildom/shared';

/** Admin API response shapes (apps/api/src/admin/admin.controller.ts). */

export interface Stats {
  customers: number;
  workers: number;
  verifiedWorkers: number;
  pendingVerification: number;
  bookings: Partial<Record<BookingStatus, number>>;
  activeBookings: number;
  openComplaints: number;
  /** null when this person's role does not include money. */
  completedBookingValue: number | null;
  averageBookingValue: number | null;
  activeCategories: number;
  pendingShops: number;
  referralsToPay: number;
  refundsDue: number;
}

/** Nepal-time days, oldest first, and this week against the one before. */
export interface Trends {
  days: { date: string; bookings: number }[];
  week: Record<'bookings' | 'customers', { now: number; before: number }> & { completedValue: { now: number; before: number } | null };
}

export type JobStatus = 'OPEN' | 'BOOKED' | 'CLOSED' | 'CANCELLED';

interface ReportGroup {
  name: string;
  bookings: number;
  completed: number;
  value: number;
}
export interface Report {
  totals: { bookings: number; completed: number; fellThrough: number; value: number; newCustomers: number; newWorkers: number };
  services: ReportGroup[];
  workers: ReportGroup[];
  rows: {
    id: string;
    requestedAt: string;
    completedAt: string | null;
    status: BookingStatus;
    job: string;
    service: string;
    customer: string;
    worker: string;
    amount: number | null;
    charged: string;
    emergency: boolean;
  }[];
}

export type PaymentStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';

export interface Paged<T> {
  total: number;
  items: T[];
}

export type Role = 'CUSTOMER' | 'WORKER' | 'SUPPLIER' | 'ADMIN' | 'OPS';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'RESTRICTED';
export type VerificationStatus = 'NOT_SUBMITTED' | 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';

export interface UserRow {
  id: string;
  phone: string;
  fullName: string;
  role: Role;
  status: AccountStatus;
  createdAt: string;
  workerProfile: {
    id: string;
    verificationLevel: number;
    verificationStatus: VerificationStatus;
    ratingAvg: number;
    jobsCompleted: number;
  } | null;
}

export interface VerificationDoc {
  id: string;
  type: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  reviewNote?: string | null;
  mimeType?: string;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface QueueItem {
  id: string;
  userId: string;
  experienceYears: number;
  city: string | null;
  verificationLevel: number;
  verificationStatus: VerificationStatus;
  updatedAt: string;
  user: { id: string; fullName: string; phone: string; createdAt: string };
  skills: { category: { nameEn: string } }[];
  documents: VerificationDoc[];
}

export interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  meta: Record<string, unknown> | null;
  createdAt: string;
  actor: { fullName: string; role: Role } | null;
}

export interface UserDetail {
  id: string;
  phone: string;
  email: string | null;
  emailVerifiedAt: string | null;
  fullName: string;
  role: Role;
  status: AccountStatus;
  locale: string;
  createdAt: string;
  shop: { id: string; name: string; status: ShopStatus } | null;
  addresses: { id: string; label: string; line1: string; area: string | null; city: string }[];
  workerProfile: {
    id: string;
    providerType: 'INDIVIDUAL' | 'CONTRACTOR' | 'ENGINEER' | 'ARCHITECT';
    companyName: string | null;
    teamSize: number | null;
    licenseNo: string | null;
    bio: string | null;
    dateOfBirth: string | null;
    experienceYears: number;
    specializations: string[];
    hourlyRate: number | null;
    city: string | null;
    serviceRadiusKm: number;
    isAvailable: boolean;
    verificationLevel: number;
    verificationStatus: VerificationStatus;
    verifiedAt: string | null;
    ratingAvg: number;
    ratingCount: number;
    jobsCompleted: number;
    skills: { category: { nameEn: string } }[];
    documents: VerificationDoc[];
    portfolio: { id: string; title: string; description: string | null; mediaKeys: string[] }[];
  } | null;
  _count: { customerBookings: number; complaints: number; complaintsAgainst: number };
  history: ActivityEntry[];
}

export interface BookingRow {
  id: string;
  status: BookingStatus;
  agreedAmount: number | null;
  scheduledAt: string | null;
  respondBy: string;
  createdAt: string;
  updatedAt: string;
  job: { title: string; category: { nameEn: string } };
  customer: { id: string; fullName: string; phone: string };
  worker: { id: string; user: { fullName: string; phone: string } };
}

export interface BookingDetail {
  id: string;
  status: BookingStatus;
  agreedAmount: number | null;
  scheduledAt: string | null;
  respondBy: string;
  createdAt: string;
  statusReason: string | null;
  pricingModel: 'FIXED' | 'HOURLY' | 'HALF_DAY' | 'FULL_DAY';
  hours: number | null;
  isEmergency: boolean;
  emergencyFee: number;
  commissionAmount: number;
  commissionPaidAt: string | null;
  discount: number;
  planStatus: string | null;
  milestones: { id: string; title: string; amount: number; doneAt: string | null; paid: number }[];
  payments: { id: string; amount: number; method: string; reference: string | null; status: PaymentStatus; createdAt: string; online: boolean; milestoneId: string | null; refund: 'DUE' | 'DONE' | null }[];
  job: { id: string; title: string; description: string; addressText: string | null; category: { nameEn: string; nameNe: string } };
  customer: { id: string; fullName: string; phone: string | null };
  worker: { id: string; userId: string; verificationLevel: number; ratingAvg: number; user: { fullName: string; phone: string | null } };
  review: { id: string; overall: number } | null;
  availableActions: BookingAction[];
  events: { id: string; fromStatus: BookingStatus | null; toStatus: BookingStatus; action: string; actorRole: string; note: string | null; createdAt: string }[];
}

export interface ComplaintRow {
  id: string;
  type: ComplaintType;
  subject: string;
  description: string;
  status: ComplaintStatus;
  resolution: string | null;
  bookingId: string | null;
  createdAt: string;
  updatedAt: string;
  author: { id: string; fullName: string; role: Role };
  against: { id: string; fullName: string; role: Role } | null;
}

export interface ShopRow {
  id: string;
  name: string;
  city: string | null;
  panNo: string | null;
  isOpen: boolean;
  ratingAvg: number;
  ratingCount: number;
  status: ShopStatus;
  updatedAt: string;
  user: { id: string; fullName: string; phone: string };
  _count: { products: number; orders: number };
}
export interface ShopDetail extends Omit<ShopRow, '_count'> {
  about: string | null;
  addressText: string | null;
  lat: number | null;
  lng: number | null;
  deliveryKm: number;
  deliveryFee: number;
  freeDeliveryFrom: number | null;
  statusNote: string | null;
  createdAt: string;
  _count: { orders: number };
  products: { id: string; name: string; description: string | null; category: string; unit: string; price: number; inStock: boolean; hidden: boolean; imageUrl: string | null }[];
}
export interface OrderRow {
  id: string;
  status: OrderStatus;
  statusReason: string | null;
  total: number;
  paidAt: string | null;
  createdAt: string;
  buyer: { id: string; fullName: string };
  shop: { id: string; name: string };
  items: { id: string; name: string; quantity: number }[];
}
export interface OrderDetail extends Omit<OrderRow, 'items' | 'buyer' | 'shop'> {
  addressText: string | null;
  note: string | null;
  deliveryFee: number;
  discount: number;
  refundDue: number | boolean;
  online: { id: string; gateway: string; amount: number; status: OnlineStatus; reference: string | null; createdAt: string }[];
  acceptedAt: string | null;
  deliveredAt: string | null;
  paidMethod: string | null;
  commissionAmount: number;
  commissionPaidAt: string | null;
  buyer: { id: string; fullName: string; phone: string };
  shop: { id: string; name: string; user: { phone: string } };
  project: { id: string; name: string } | null;
  review: { rating: number; comment: string | null } | null;
  items: { id: string; name: string; unit: string; price: number; quantity: number }[];
}

export interface CategoryRow {
  id: string;
  imageUrl: string | null;
  slug: string;
  nameEn: string;
  nameNe: string;
  icon: string;
  active: boolean;
  sortOrder: number;
}
