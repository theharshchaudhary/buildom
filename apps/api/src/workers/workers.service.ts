import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ProviderSearchInput, WorkerProfileInput } from '@buildom/shared';
import { StorageService } from '../common/common.module';
import { badRequest, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { boundingBox, distanceKm } from './geo';

/** Workers appear in search and can quote only after their identity is approved (level 2+). */
export const MIN_SEARCHABLE_LEVEL = 2;
const SEARCH_CANDIDATE_CAP = 500;

export const cardSelect = {
  id: true,
  providerType: true,
  companyName: true,
  experienceYears: true,
  hourlyRate: true,
  halfDayRate: true,
  fullDayRate: true,
  acceptsEmergency: true,
  city: true,
  baseLat: true,
  baseLng: true,
  serviceRadiusKm: true,
  isAvailable: true,
  verificationLevel: true,
  ratingAvg: true,
  ratingCount: true,
  jobsCompleted: true,
  user: { select: { fullName: true, avatarKey: true } },
  skills: { select: { category: { select: { id: true, slug: true, nameEn: true, nameNe: true, imageKey: true } } } },
  // The newest past-work photo is the cover of the card.
  portfolio: { where: { mediaKeys: { isEmpty: false } }, orderBy: { createdAt: 'desc' }, take: 1, select: { mediaKeys: true } },
} satisfies Prisma.WorkerProfileSelect;

type CardRow = Prisma.WorkerProfileGetPayload<{ select: typeof cardSelect }>;

@Injectable()
export class WorkersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
  ) {}

  toCard(w: CardRow, distance?: number) {
    return {
      id: w.id,
      fullName: w.user.fullName,
      providerType: w.providerType,
      companyName: w.companyName,
      avatarUrl: this.storage.publicUrl(w.user.avatarKey),
      categories: w.skills.map(({ category: { imageKey, ...c } }) => ({ ...c, imageUrl: this.storage.publicUrl(imageKey) })),
      coverUrl: this.storage.publicUrl(w.portfolio.find((p) => p.mediaKeys.length)?.mediaKeys[0] ?? null),
      experienceYears: w.experienceYears,
      hourlyRate: w.hourlyRate,
      halfDayRate: w.halfDayRate,
      fullDayRate: w.fullDayRate,
      acceptsEmergency: w.acceptsEmergency,
      city: w.city,
      serviceRadiusKm: w.serviceRadiusKm,
      isAvailable: w.isAvailable,
      verificationLevel: w.verificationLevel,
      ratingAvg: Math.round(w.ratingAvg * 10) / 10,
      ratingCount: w.ratingCount,
      jobsCompleted: w.jobsCompleted,
      distanceKm: distance === undefined ? null : Math.round(distance * 10) / 10,
    };
  }

  /**
   * Rule-based search and ranking (requirements 3.4 / 9.2). AI matching comes later.
   * Filters run in SQL; distance and the "best" score are computed here,
   * which is fine at MVP scale. Move to PostGIS when the candidate cap is hit.
   */
  async search(f: ProviderSearchInput) {
    const where: Prisma.WorkerProfileWhereInput = {
      verificationLevel: { gte: f.verifiedOnly ? 3 : MIN_SEARCHABLE_LEVEL },
      user: { status: 'ACTIVE' },
      ...(f.type ? { providerType: f.type } : {}),
      ...(f.categoryId ? { skills: { some: { categoryId: f.categoryId } } } : {}),
      ...(f.minRating !== undefined ? { ratingAvg: { gte: f.minRating } } : {}),
      ...(f.minExperience !== undefined ? { experienceYears: { gte: f.minExperience } } : {}),
      ...(f.maxRate !== undefined ? { hourlyRate: { lte: f.maxRate } } : {}),
      ...(f.availableOnly ? { isAvailable: true } : {}),
    };
    if (f.q) {
      where.OR = [
        { user: { fullName: { contains: f.q, mode: 'insensitive' } } },
        { companyName: { contains: f.q, mode: 'insensitive' } },
        { specializations: { has: f.q } },
        { skills: { some: { category: { nameEn: { contains: f.q, mode: 'insensitive' } } } } },
        { skills: { some: { category: { nameNe: { contains: f.q } } } } },
      ];
    }
    const hasPoint = f.lat !== undefined && f.lng !== undefined;
    const maxKm = f.maxDistanceKm ?? 25;
    if (hasPoint) {
      const b = boundingBox(f.lat!, f.lng!, maxKm);
      where.baseLat = { gte: b.minLat, lte: b.maxLat };
      where.baseLng = { gte: b.minLng, lte: b.maxLng };
    }

    const rows = await this.prisma.workerProfile.findMany({ where, select: cardSelect, take: SEARCH_CANDIDATE_CAP });

    let scored = rows.map((w) => {
      const d =
        hasPoint && w.baseLat !== null && w.baseLng !== null
          ? distanceKm(f.lat!, f.lng!, w.baseLat, w.baseLng)
          : undefined;
      return { w, d, score: this.score(w, d, maxKm) };
    });
    if (hasPoint) scored = scored.filter((s) => s.d !== undefined && s.d <= maxKm);

    const by: Record<ProviderSearchInput['sort'], (a: (typeof scored)[0], b: (typeof scored)[0]) => number> = {
      best: (a, b) => b.score - a.score,
      rating: (a, b) => b.w.ratingAvg - a.w.ratingAvg || b.w.ratingCount - a.w.ratingCount,
      distance: (a, b) => (a.d ?? Infinity) - (b.d ?? Infinity),
      price: (a, b) => (a.w.hourlyRate ?? Infinity) - (b.w.hourlyRate ?? Infinity),
      experience: (a, b) => b.w.experienceYears - a.w.experienceYears,
    };
    scored.sort(by[f.sort]);

    const start = (f.page - 1) * f.pageSize;
    return {
      total: scored.length,
      page: f.page,
      pageSize: f.pageSize,
      items: scored.slice(start, start + f.pageSize).map((s) => this.toCard(s.w, s.d)),
    };
  }

  /** 0–1 score mixing rating (Bayesian-smoothed), verification, proximity, experience and availability. */
  private score(w: CardRow, d: number | undefined, maxKm: number) {
    const prior = 3.5;
    const k = 5; // reviews before a worker's own average dominates
    const rating = (w.ratingAvg * w.ratingCount + prior * k) / (w.ratingCount + k) / 5;
    const level = (w.verificationLevel - 1) / 3;
    const near = d === undefined ? 0.5 : 1 - Math.min(d / maxKm, 1);
    const exp = Math.min(w.experienceYears / 15, 1);
    return 0.35 * rating + 0.2 * level + 0.25 * near + 0.1 * exp + 0.1 * (w.isAvailable ? 1 : 0);
  }

  /** Approved, available workers whose skills and service area cover a job. Used to notify about new postings. */
  async matchingWorkerUserIds(categoryId: string, lat: number | null, lng: number | null): Promise<string[]> {
    const rows = await this.prisma.workerProfile.findMany({
      where: {
        verificationLevel: { gte: MIN_SEARCHABLE_LEVEL },
        isAvailable: true,
        user: { status: 'ACTIVE' },
        skills: { some: { categoryId } },
      },
      select: { userId: true, baseLat: true, baseLng: true, serviceRadiusKm: true },
      take: SEARCH_CANDIDATE_CAP,
    });
    if (lat === null || lng === null) return rows.map((r) => r.userId);
    return rows
      .filter((r) => r.baseLat === null || r.baseLng === null || distanceKm(lat, lng, r.baseLat, r.baseLng) <= r.serviceRadiusKm)
      .map((r) => r.userId);
  }

  async publicProfile(id: string) {
    const w = await this.prisma.workerProfile.findFirst({
      where: { id, user: { status: 'ACTIVE' }, verificationLevel: { gte: MIN_SEARCHABLE_LEVEL } },
      select: {
        ...cardSelect,
        teamSize: true,
        licenseNo: true,
        bio: true,
        specializations: true,
        workDays: true,
        workStartHour: true,
        workEndHour: true,
        portfolio: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!w) throw notFound('Provider');
    const reviews = await this.reviews(id, 1, 5);
    return {
      ...this.toCard(w),
      bio: w.bio,
      teamSize: w.teamSize,
      // Shown once staff have checked it.
      licenseNo: w.verificationLevel >= 3 ? w.licenseNo : null,
      workDays: w.workDays,
      workStartHour: w.workStartHour,
      workEndHour: w.workEndHour,
      specializations: w.specializations,
      portfolio: w.portfolio.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        categoryId: p.categoryId,
        mediaUrls: p.mediaKeys.map((k) => this.storage.publicUrl(k)),
      })),
      recentReviews: reviews.items,
    };
  }

  async reviews(workerId: string, page = 1, pageSize = 20) {
    const where = { workerId, hidden: false };
    const [total, rows] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { author: { select: { fullName: true } } },
      }),
    ]);
    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        overall: r.overall,
        quality: r.quality,
        timeliness: r.timeliness,
        professionalism: r.professionalism,
        communication: r.communication,
        value: r.value,
        comment: r.comment,
        // first name only, for reviewer privacy
        authorName: r.author.fullName.split(' ')[0],
        createdAt: r.createdAt,
      })),
    };
  }

  // ---------- the worker's own profile ----------

  async profileFor(userId: string) {
    const p = await this.prisma.workerProfile.findUnique({
      where: { userId },
      include: {
        skills: { select: { categoryId: true } },
        portfolio: { orderBy: { createdAt: 'desc' } },
        documents: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, type: true, status: true, reviewNote: true, createdAt: true },
        },
      },
    });
    if (!p) throw notFound('Worker profile');
    const { skills, portfolio, ...rest } = p;
    return {
      ...rest,
      categoryIds: skills.map((s) => s.categoryId),
      portfolio: portfolio.map((i) => ({ ...i, mediaUrls: i.mediaKeys.map((k) => this.storage.publicUrl(k)) })),
    };
  }

  async updateProfile(userId: string, input: WorkerProfileInput) {
    const { categoryIds, ...fields } = input;
    if (fields.hourlyRate !== undefined) {
      const { minHourlyRate, maxHourlyRate } = await this.settings.all();
      if (fields.hourlyRate < minHourlyRate) {
        throw badRequest('RATE_TOO_LOW', 'errors.rateTooLow', { hourlyRate: 'errors.rateTooLow' });
      }
      if (maxHourlyRate > 0 && fields.hourlyRate > maxHourlyRate) {
        throw badRequest('RATE_TOO_HIGH', 'errors.rateTooHigh', { hourlyRate: 'errors.rateTooHigh' });
      }
    }
    const valid = await this.prisma.serviceCategory.count({ where: { id: { in: categoryIds }, active: true } });
    if (valid !== new Set(categoryIds).size) throw badRequest('BAD_CATEGORY', 'errors.pickOneSkill');

    const profile = await this.prisma.workerProfile.findUniqueOrThrow({ where: { userId } });
    // Staff checked the old licence and business, so a changed one goes back to them. Identity stays verified.
    const claims = ['providerType', 'companyName', 'licenseNo'] as const;
    const recheck = profile.verificationLevel > 2 && claims.some((k) => fields[k] !== undefined && fields[k] !== profile[k]);
    await this.prisma.$transaction([
      this.prisma.workerProfile.update({
        where: { id: profile.id },
        data: { ...fields, ...(recheck ? { verificationLevel: 2, verificationStatus: 'PENDING' as const } : {}) },
      }),
      this.prisma.workerSkill.deleteMany({ where: { workerId: profile.id } }),
      this.prisma.workerSkill.createMany({
        data: [...new Set(categoryIds)].map((categoryId) => ({ workerId: profile.id, categoryId })),
      }),
    ]);
    return this.profileFor(userId);
  }
}
