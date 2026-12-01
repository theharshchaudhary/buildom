import type { BookingAction, BookingStatus, Locale, Role } from '@buildom/shared';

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
}

export interface Category {
  id: string;
  slug: string;
  nameEn: string;
  nameNe: string;
  icon: string;
}

export interface ProviderCard {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  categories: Pick<Category, 'id' | 'slug' | 'nameEn' | 'nameNe'>[];
  experienceYears: number;
  hourlyRate: number | null;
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

export interface BookingDetail extends Booking {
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
