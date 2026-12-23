import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { ProviderType } from '@buildom/shared';
import { api, mediaUrl } from './api';
import type { Address, Booking, BookingDetail, Category, Job, JobQuote, MaterialOrder, MyQuote, MyShop, Paged, ProductCard, ProjectDetail, ProjectSummary, ProviderCard, Shop, WorkerFeedJob } from './types';

/** How often open screens check for changes made by the other person. */
export const LIVE_MS = 10_000;

export interface PublicConfig {
  emergencyFeePercent: number;
  emergencyResponseMinutes: number;
  providerResponseHours: number;
  signupsOpen: boolean;
  /** Whether the app's own slides show at the top of the home screen. */
  homeSlides?: boolean;
  buildCostBasic?: number;
  buildCostStandard?: number;
  buildCostPremium?: number;
  referralReward?: number;
  /** Null until staff set up push notifications. */
  push?: { projectId: string; appId: string; apiKey: string; senderId: string } | null;
  /** Whether the server can send email. */
  email?: boolean;
}
export const usePublicConfig = () =>
  useQuery({ queryKey: ['config'], queryFn: () => api<PublicConfig>('GET', '/config', { auth: false }) });

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('GET', '/categories', { auth: false }), staleTime: 10 * 60_000 });

export interface ProviderQuery {
  type?: ProviderType;
  categoryId?: string;
  q?: string;
  lat?: number;
  lng?: number;
  sort?: 'best' | 'rating' | 'distance' | 'price' | 'experience';
  availableOnly?: boolean;
  verifiedOnly?: boolean;
  pageSize?: number;
}

export const useProviders = (params: ProviderQuery) =>
  useQuery({
    queryKey: ['providers', params],
    queryFn: () => api<Paged<ProviderCard>>('GET', '/providers', { query: { ...params }, auth: false }),
  });

export interface ProviderProfile extends ProviderCard {
  workDays: number[];
  workStartHour: number;
  workEndHour: number;
  teamSize?: number | null;
  licenseNo?: string | null;
  bio: string | null;
  specializations: string[];
  portfolio: { id: string; title: string; description: string | null; mediaUrls: (string | null)[] }[];
  recentReviews: { id: string; overall: number; comment: string | null; authorName: string; createdAt: string }[];
}

export const useProvider = (id: string) =>
  useQuery({ queryKey: ['provider', id], queryFn: () => api<ProviderProfile>('GET', `/providers/${id}`, { auth: false }) });

export const useBookings = (scope: 'active' | 'past' | 'all', enabled = true) =>
  useQuery({ queryKey: ['bookings', scope], queryFn: () => api<Booking[]>('GET', '/bookings', { query: { scope } }), refetchInterval: LIVE_MS, enabled });

export const useWorkerFeed = () =>
  useQuery({
    queryKey: ['worker-feed'],
    queryFn: () => api<{ verified: boolean; items: WorkerFeedJob[] }>('GET', '/worker/jobs/feed'),
    refetchInterval: LIVE_MS,
  });

export interface WorkerSelf {
  id: string;
  providerType?: ProviderType;
  companyName?: string | null;
  teamSize?: number | null;
  licenseNo?: string | null;
  verificationLevel: number;
  verificationStatus: 'NOT_SUBMITTED' | 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';
  categoryIds: string[];
  experienceYears: number;
  hourlyRate: number | null;
  city: string | null;
  isAvailable: boolean;
  ratingAvg: number;
  ratingCount: number;
  jobsCompleted: number;
  documents: { id: string; type: string; status: string; reviewNote: string | null }[];
  specializations: string[];
  bio: string | null;
  baseLat: number | null;
  baseLng: number | null;
  serviceRadiusKm: number;
  halfDayRate: number | null;
  fullDayRate: number | null;
  acceptsEmergency: boolean;
  workDays: number[];
  workStartHour: number;
  workEndHour: number;
  portfolio: { id: string; title: string; description: string | null; mediaUrls: (string | null)[] }[];
}

export const useWorkerSelf = () =>
  useQuery({ queryKey: ['worker-self'], queryFn: () => api<WorkerSelf>('GET', '/worker/profile') });

export const useBooking = (id: string) =>
  useQuery({ queryKey: ['booking', id], queryFn: () => api<BookingDetail>('GET', `/bookings/${id}`), refetchInterval: LIVE_MS });

/** Your own photo. Shares its answer with the account screen. */
export const useAvatar = () => mediaUrl(useQuery({ queryKey: ['me'], queryFn: () => api<{ avatarUrl: string | null }>('GET', '/me') }).data?.avatarUrl);

export const useAddresses = () =>
  useQuery({ queryKey: ['addresses'], queryFn: () => api<Address[]>('GET', '/me/addresses') });

export const useMyJobs = () => useQuery({ queryKey: ['my-jobs'], queryFn: () => api<Job[]>('GET', '/jobs/mine') });
export const useJob = (id: string) => useQuery({ queryKey: ['job', id], queryFn: () => api<Job>('GET', `/jobs/${id}`) });
export const useJobQuotes = (id: string, enabled: boolean) =>
  useQuery({ queryKey: ['job-quotes', id], queryFn: () => api<JobQuote[]>('GET', `/jobs/${id}/quotes`), enabled, refetchInterval: LIVE_MS });
export const useMyQuotes = (enabled = true) =>
  useQuery({ queryKey: ['my-quotes'], queryFn: () => api<MyQuote[]>('GET', '/worker/quotes'), enabled, refetchInterval: LIVE_MS });
export const useProjects = (enabled = true) =>
  useQuery({ queryKey: ['projects'], queryFn: () => api<ProjectSummary[]>('GET', '/projects'), enabled });
export const useProject = (id: string) => useQuery({ queryKey: ['project', id], queryFn: () => api<ProjectDetail>('GET', `/projects/${id}`) });

export const useProducts = (params: { q?: string; category?: string; sort?: 'new' | 'price'; lat?: number; lng?: number }) =>
  useInfiniteQuery({
    queryKey: ['products', params],
    queryFn: ({ pageParam }) => api<Paged<ProductCard>>('GET', '/materials', { query: { ...params, page: pageParam }, auth: false }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
export const useShop = (id: string) => useQuery({ queryKey: ['shop', id], queryFn: () => api<Shop>('GET', `/shops/${id}`, { auth: false }) });
export const useMyShop = () => useQuery({ queryKey: ['my-shop'], queryFn: () => api<MyShop>('GET', '/shop') });
export const useOrders = (scope?: 'active' | 'past') =>
  useQuery({ queryKey: ['orders', scope ?? 'all'], queryFn: () => api<MaterialOrder[]>('GET', '/orders', { query: { scope } }), refetchInterval: LIVE_MS });
export const useOrder = (id: string) =>
  useQuery({ queryKey: ['order', id], queryFn: () => api<MaterialOrder>('GET', `/orders/${id}`), refetchInterval: LIVE_MS });
