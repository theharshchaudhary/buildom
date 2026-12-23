import type { BookingAction, BookingStatus, ExpenseKind, Locale, OrderAction, OrderStatus, PlanStatus, PricingModel, ProviderType, Role, ShopStatus } from '@buildom/shared';

/** Response shapes from the API (apps/api). Keep in step with the controllers. */

export interface SessionUser {
  id: string;
  phone: string;
  fullName: string;
  role: Role;
  locale: Locale;
  email: string | null;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export interface OtpSent {
  sentTo: string;
  cooldownSeconds: number;
  /** Only in development, when the API prints SMS to its log. */
  devCode?: string;
  /** How a password-reset code was sent. Missing from older servers. */
  via?: 'sms' | 'email';
}

export interface Category {
  id: string;
  slug: string;
  nameEn: string;
  nameNe: string;
  icon: string;
  /** Missing from older servers. */
  imageUrl?: string | null;
}

export interface ProviderCard {
  id: string;
  fullName: string;
  /** Missing from older servers. */
  providerType?: ProviderType;
  companyName?: string | null;
  avatarUrl: string | null;
  /** Newest photo of their own work. */
  coverUrl?: string | null;
  categories: Pick<Category, 'id' | 'slug' | 'nameEn' | 'nameNe' | 'imageUrl'>[];
  experienceYears: number;
  hourlyRate: number | null;
  halfDayRate: number | null;
  fullDayRate: number | null;
  acceptsEmergency: boolean;
  city: string | null;
  serviceRadiusKm: number;
  isAvailable: boolean;
  verificationLevel: number;
  ratingAvg: number;
  ratingCount: number;
  jobsCompleted: number;
  distanceKm: number | null;
}

export interface Paged<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

export interface Booking {
  id: string;
  status: BookingStatus;
  scheduledAt: string | null;
  agreedAmount: number | null;
  pricingModel: PricingModel;
  hours: number | null;
  isEmergency: boolean;
  emergencyFee: number;
  /** Paid by Buildom. The customer pays the agreed amount less this. */
  discount: number;
  respondBy: string;
  createdAt: string;
  job: {
    id: string;
    title: string;
    addressText: string | null;
    category: { id: string; nameEn: string; nameNe: string; icon: string };
  };
  customer: { id: string; fullName: string; phone: string | null };
  worker: {
    id: string;
    verificationLevel: number;
    ratingAvg: number;
    user: { fullName: string; phone: string | null; avatarKey: string | null };
  };
  proposedAmount: number | null;
  proposedReason: string | null;
  unreadMessages: number;
  availableActions: BookingAction[];
  canReview: boolean;
}

export interface WorkerFeedJob {
  id: string;
  title: string;
  description: string;
  addressText: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  preferredDate: string | null;
  distanceKm: number | null;
  createdAt: string;
  category: { nameEn: string; nameNe: string; icon: string };
}

/** Money Buildom still has to send back, or has sent back. */
export type Refund = 'DUE' | 'DONE' | null;

export interface Milestone {
  id: string;
  title: string;
  amount: number;
  doneAt: string | null;
  /** Paid, or waiting for the worker to confirm. */
  recorded: number;
  paid: number;
}

export interface Payment {
  id: string;
  amount: number;
  /** A payment method staff set up, or the gateway when `online`. */
  method: string;
  online: boolean;
  milestoneId: string | null;
  refund: Refund;
  reference: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  recordedByRole: Role;
  createdAt: string;
}

export interface BookingDetail extends Booking {
  completedAt: string | null;
  payments: Payment[];
  planStatus: PlanStatus;
  milestones: Milestone[];
  /** Paid in the app when nothing was left to pay. */
  surplus: { id: string; amount: number; method: string; refund: Refund }[];
  statusReason: string | null;
  job: Booking['job'] & { description: string; lat: number | null; lng: number | null };
  review: { id: string; overall: number } | null;
  events: {
    id: string;
    action: string;
    toStatus: string;
    actorRole: string;
    note: string | null;
    createdAt: string;
  }[];
}

export interface Address {
  id: string;
  label: string;
  line1: string;
  area: string | null;
  city: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
}

export type JobStatus = 'OPEN' | 'BOOKED' | 'CLOSED' | 'CANCELLED';

export interface Job {
  id: string;
  customerId: string;
  title: string;
  description: string;
  status: JobStatus;
  addressText: string | null;
  lat: number | null;
  lng: number | null;
  preferredDate: string | null;
  preferredTimeSlot: 'MORNING' | 'AFTERNOON' | 'EVENING' | 'ANY';
  budgetMin: number | null;
  budgetMax: number | null;
  targetWorkerId: string | null;
  attachmentUrls: (string | null)[];
  createdAt: string;
  category: { id?: string; nameEn: string; nameNe: string; icon: string };
  quoteCount?: number;
  bookings?: { id: string; status: string }[];
}

export interface JobQuote {
  id: string;
  amount: number;
  message: string | null;
  estimatedDuration: string | null;
  counterAmount: number | null;
  counterDeclined: boolean;
  status: 'SUBMITTED' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'EXPIRED';
  createdAt: string;
  worker: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    verificationLevel: number;
    ratingAvg: number;
    ratingCount: number;
    jobsCompleted: number;
    experienceYears: number;
  };
}

export interface MyQuote {
  id: string;
  amount: number;
  counterAmount: number | null;
  status: JobQuote['status'];
  createdAt: string;
  job: { id: string; title: string; status: JobStatus; category: { nameEn: string; nameNe: string } };
}

interface ProjectBase {
  id: string;
  name: string;
  type: string;
  status: 'PLANNING' | 'ACTIVE' | 'DONE';
  addressText: string | null;
  areaSqft: number | null;
  budget: number | null;
  estimate: number;
  paidToWorkers: number;
  spent: number;
}
export interface ProjectSummary extends ProjectBase {
  stagesDone: number;
  stageCount: number;
  jobCount: number;
}
export interface ProjectDetail extends ProjectBase {
  stages: { id: string; name: string; nameNe?: string | null; done: boolean }[];
  items: { id: string; kind: ExpenseKind; name: string; unit: string; quantity: number; rate: number }[];
  expenses: { id: string; kind: ExpenseKind; title: string; amount: number; spentAt: string }[];
  /** Missing from older servers. */
  paidForMaterials?: number;
  orders?: { id: string; status: OrderStatus; total: number; paidAt: string | null; createdAt: string; shop: { name: string } }[];
  jobs: (Pick<Job, 'id' | 'title' | 'status' | 'addressText' | 'budgetMin' | 'budgetMax' | 'createdAt' | 'category'>)[];
}

export interface Product {
  id: string;
  category: string;
  name: string;
  description: string | null;
  unit: string;
  price: number;
  minQuantity: number;
  inStock: boolean;
  imageUrl: string | null;
}
export interface ProductCard extends Product {
  shop: { id: string; name: string; city: string | null; ratingAvg?: number; ratingCount?: number };
  distanceKm: number | null;
  /** Null when we don't know where the buyer is. */
  delivers: boolean | null;
}
export interface Shop {
  id: string;
  name: string;
  about: string | null;
  city: string | null;
  addressText: string | null;
  deliveryKm: number;
  deliveryFee: number;
  freeDeliveryFrom: number | null;
  /** Missing from older servers, like the other optional fields below. */
  ratingAvg?: number;
  ratingCount?: number;
  products: Product[];
}
export interface MyShop extends Shop {
  panNo: string | null;
  lat: number | null;
  lng: number | null;
  isOpen: boolean;
  status: ShopStatus;
  statusNote: string | null;
  commissionDue?: number;
  payoutDue?: number;
  onHold?: number;
  products: (Product & { hidden: boolean })[];
}
export interface MaterialOrder {
  id: string;
  status: OrderStatus;
  statusReason: string | null;
  addressText: string | null;
  lat: number | null;
  lng: number | null;
  note: string | null;
  itemsTotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  paidAt: string | null;
  paidMethod: string | null;
  paidOnline: boolean;
  refunds: { id: string; amount: number; method: string; done: boolean }[];
  canPay: boolean;
  createdAt: string;
  items: { id: string; productId: string | null; name: string; unit: string; price: number; quantity: number }[];
  buyer: { fullName: string; phone: string | null };
  shop: { id: string; name: string; city: string | null; addressText: string | null; phone: string | null };
  project: { id: string; name: string } | null;
  availableActions: OrderAction[];
  canMarkPaid: boolean;
  unreadMessages?: number;
  review?: { rating: number; comment: string | null } | null;
  canReview?: boolean;
  /** Only sent to the shop. */
  commissionAmount?: number | null;
  commissionPaidAt?: string | null;
}
