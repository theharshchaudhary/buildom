import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { CreateJobInput, CreateQuoteInput } from '@buildom/shared';
import type { AuthUser } from '../common/auth.decorators';
import { NotificationsService, StorageService } from '../common/common.module';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { distanceKm } from '../workers/geo';
import { MIN_SEARCHABLE_LEVEL, WorkersService } from '../workers/workers.service';

const MAX_ATTACHMENTS = 6;

type JobLocationInput = Pick<
  CreateJobInput,
  | 'categoryId'
  | 'title'
  | 'description'
  | 'addressId'
  | 'addressText'
  | 'lat'
  | 'lng'
  | 'preferredDate'
  | 'preferredTimeSlot'
  | 'estimatedDuration'
  | 'budgetMin'
  | 'budgetMax'
  | 'projectId'
>;

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workers: WorkersService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  /** Validates category and address ownership, and copies the saved address onto the job. */
  async resolveJobData(customerId: string, input: JobLocationInput): Promise<Prisma.JobUncheckedCreateInput> {
    const category = await this.prisma.serviceCategory.findFirst({ where: { id: input.categoryId, active: true } });
    if (!category) throw badRequest('BAD_CATEGORY');

    if (input.projectId && !(await this.prisma.project.findFirst({ where: { id: input.projectId, customerId }, select: { id: true } }))) {
      throw notFound('Project');
    }

    let { addressText, lat, lng } = input;
    if (input.addressId) {
      const a = await this.prisma.address.findFirst({ where: { id: input.addressId, userId: customerId } });
      if (!a) throw notFound('Address');
      addressText ??= [a.line1, a.area, a.city].filter(Boolean).join(', ');
      lat ??= a.lat ?? undefined;
      lng ??= a.lng ?? undefined;
    }
    return {
      customerId,
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      addressId: input.addressId,
      addressText,
      lat,
      lng,
      preferredDate: input.preferredDate,
      preferredTimeSlot: input.preferredTimeSlot,
      estimatedDuration: input.estimatedDuration,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
      projectId: input.projectId,
    };
  }

  /** Posts a job. Open postings notify matching workers; a targetWorkerId sends it to one provider only. */
  async create(customerId: string, input: CreateJobInput) {
    const data = await this.resolveJobData(customerId, input);
    let targetUserId: string | null = null;
    if (input.targetWorkerId) {
      const w = await this.prisma.workerProfile.findFirst({
        where: { id: input.targetWorkerId, verificationLevel: { gte: MIN_SEARCHABLE_LEVEL }, user: { status: 'ACTIVE' } },
        select: { id: true, userId: true },
      });
      if (!w) throw notFound('Provider');
      data.targetWorkerId = w.id;
      targetUserId = w.userId;
    }
    const job = await this.prisma.job.create({ data });

    const recipients = targetUserId
      ? [targetUserId]
      : await this.workers.matchingWorkerUserIds(job.categoryId, job.lat, job.lng);
    for (const uid of recipients) {
      await this.notifications.notify(uid, 'job.new', { entityType: 'Job', entityId: job.id });
    }
    return this.present(job);
  }

  async addAttachments(jobId: string, customerId: string, files: Express.Multer.File[]) {
    const job = await this.prisma.job.findFirst({ where: { id: jobId, customerId } });
    if (!job) throw notFound('Job');
    if (job.attachmentKeys.length + files.length > MAX_ATTACHMENTS) throw badRequest('TOO_MANY_FILES');
    const keys: string[] = [];
    for (const f of files) keys.push((await this.storage.save(f, 'public', `jobs/${jobId}`)).key);
    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: { attachmentKeys: { push: keys } },
    });
    return this.present(updated);
  }

  async mine(customerId: string) {
    const jobs = await this.prisma.job.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      include: {
        category: { select: { nameEn: true, nameNe: true, icon: true } },
        _count: { select: { quotes: { where: { status: 'SUBMITTED' } } } },
      },
      take: 100,
    });
    return jobs.map((j) => ({ ...this.present(j), quoteCount: j._count.quotes }));
  }

  /** Open jobs a worker could quote on: their skills, inside their service radius, not already quoted. */
  async feed(workerUserId: string) {
    const w = await this.prisma.workerProfile.findUnique({
      where: { userId: workerUserId },
      include: { skills: { select: { categoryId: true } } },
    });
    if (!w) throw notFound('Worker profile');
    if (w.verificationLevel < MIN_SEARCHABLE_LEVEL) return { verified: false, items: [] };

    const jobs = await this.prisma.job.findMany({
      where: {
        status: 'OPEN',
        categoryId: { in: w.skills.map((s) => s.categoryId) },
        OR: [{ targetWorkerId: null }, { targetWorkerId: w.id }],
        quotes: { none: { workerId: w.id } },
        bookings: { none: { status: { in: ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS'] } } },
      },
      include: { category: { select: { nameEn: true, nameNe: true, icon: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const items = jobs
      .map((j) => {
        const d =
          j.lat !== null && j.lng !== null && w.baseLat !== null && w.baseLng !== null
            ? distanceKm(w.baseLat, w.baseLng, j.lat, j.lng)
            : null;
        return { ...this.present(j, { hideExactLocation: true }), distanceKm: d === null ? null : Math.round(d * 10) / 10 };
      })
      .filter((j) => j.distanceKm === null || j.distanceKm <= w.serviceRadiusKm);
    return { verified: true, items };
  }

  async get(jobId: string, user: AuthUser) {
    const found = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: {
        category: { select: { id: true, nameEn: true, nameNe: true, icon: true } },
        bookings: { select: { id: true, status: true }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!found) throw notFound('Job');
    // Bookings on the job are for the customer and staff only.
    const { bookings, ...job } = found;
    if (user.role === 'ADMIN' || user.role === 'OPS' || job.customerId === user.id) return { ...this.present(job), bookings };
    if (user.role === 'WORKER') {
      const w = await this.prisma.workerProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
      const visible =
        w && (job.targetWorkerId === null ? job.status === 'OPEN' : job.targetWorkerId === w.id);
      // Workers see the area only; the exact address comes with a confirmed booking.
      if (visible) return this.present(job, { hideExactLocation: true });
    }
    throw notFound('Job');
  }

  async cancel(jobId: string, customerId: string) {
    const job = await this.prisma.job.findFirst({ where: { id: jobId, customerId } });
    if (!job) throw notFound('Job');
    if (job.status !== 'OPEN') throw conflict('JOB_NOT_OPEN');
    const active = await this.prisma.booking.count({
      where: { jobId, status: { in: ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS'] } },
    });
    if (active) throw conflict('JOB_HAS_ACTIVE_BOOKING');
    await this.prisma.$transaction([
      this.prisma.job.update({ where: { id: jobId }, data: { status: 'CANCELLED' } }),
      this.prisma.quote.updateMany({ where: { jobId, status: 'SUBMITTED' }, data: { status: 'DECLINED' } }),
    ]);
    return { ok: true };
  }

  // ---------- quotes ----------

  async submitQuote(jobId: string, workerUserId: string, input: CreateQuoteInput) {
    const w = await this.prisma.workerProfile.findUnique({
      where: { userId: workerUserId },
      include: { skills: { select: { categoryId: true } } },
    });
    if (!w) throw notFound('Worker profile');
    if (w.verificationLevel < MIN_SEARCHABLE_LEVEL) throw forbidden('NOT_VERIFIED');
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job || job.status !== 'OPEN') throw notFound('Job');
    if (job.targetWorkerId && job.targetWorkerId !== w.id) throw notFound('Job');
    if (!w.skills.some((s) => s.categoryId === job.categoryId)) throw forbidden('SKILL_MISMATCH');
    if (input.validUntil && input.validUntil < new Date()) throw badRequest('VALID_UNTIL_PAST');

    const validDays = await this.settings.get('quoteValidDays');
    const validUntil = input.validUntil ?? (validDays > 0 ? new Date(Date.now() + validDays * 86_400_000) : undefined);
    try {
      const quote = await this.prisma.quote.create({ data: { ...input, validUntil, jobId, workerId: w.id } });
      await this.notifications.notify(job.customerId, 'quote.received', { entityType: 'Job', entityId: jobId });
      return quote;
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw conflict('ALREADY_QUOTED');
      throw e;
    }
  }

  async quotesForJob(jobId: string, customerId: string) {
    const job = await this.prisma.job.findFirst({ where: { id: jobId, customerId }, select: { id: true } });
    if (!job) throw notFound('Job');
    const quotes = await this.prisma.quote.findMany({
      where: { jobId },
      orderBy: { amount: 'asc' },
      include: {
        worker: {
          select: {
            id: true,
            experienceYears: true,
            verificationLevel: true,
            ratingAvg: true,
            ratingCount: true,
            jobsCompleted: true,
            user: { select: { fullName: true, avatarKey: true } },
          },
        },
      },
    });
    return quotes.map((q) => ({
      ...q,
      worker: {
        ...q.worker,
        fullName: q.worker.user.fullName,
        avatarUrl: this.storage.publicUrl(q.worker.user.avatarKey),
        user: undefined,
      },
    }));
  }

  async myQuotes(workerUserId: string) {
    return this.prisma.quote.findMany({
      where: { worker: { userId: workerUserId } },
      orderBy: { createdAt: 'desc' },
      include: { job: { select: { id: true, title: true, status: true, category: { select: { nameEn: true, nameNe: true } } } } },
      take: 100,
    });
  }

  // ---------- agreeing on a price ----------

  /** The customer suggests another price for a quote. A new suggestion replaces the last one. */
  async counterQuote(quoteId: string, customerId: string, amount: number) {
    const quote = await this.prisma.quote.findFirst({
      where: { id: quoteId, status: 'SUBMITTED', job: { customerId, status: 'OPEN' } },
      select: { jobId: true, amount: true, worker: { select: { userId: true } } },
    });
    if (!quote) throw notFound('Quote');
    if (quote.amount === amount) throw badRequest('SAME_PRICE');
    const { count } = await this.prisma.quote.updateMany({ where: { id: quoteId, status: 'SUBMITTED' }, data: { counterAmount: amount, counterDeclined: false } });
    if (!count) throw conflict('QUOTE_NOT_OPEN');
    await this.notifications.notify(quote.worker.userId, 'quote.counter', { entityType: 'Job', entityId: quote.jobId, params: { amount: amount.toLocaleString('en-IN') } });
    return { ok: true };
  }

  /** The worker changes their price: to the customer's suggestion or to any other. */
  async reviseQuote(quoteId: string, workerUserId: string, amount: number) {
    return this.answerCounter(quoteId, workerUserId, { amount, counterAmount: null, counterDeclined: false }, 'quote.revised', amount);
  }

  async declineCounter(quoteId: string, workerUserId: string) {
    return this.answerCounter(quoteId, workerUserId, { counterAmount: null, counterDeclined: true }, 'quote.counter_declined');
  }

  private async answerCounter(quoteId: string, workerUserId: string, data: Prisma.QuoteUpdateManyMutationInput, event: string, amount?: number) {
    const where = { id: quoteId, status: 'SUBMITTED' as const, worker: { userId: workerUserId } };
    const quote = await this.prisma.quote.findFirst({ where, select: { jobId: true, job: { select: { customerId: true } } } });
    if (!quote) throw notFound('Quote');
    const { count } = await this.prisma.quote.updateMany({ where, data });
    if (!count) throw conflict('QUOTE_NOT_OPEN');
    await this.notifications.notify(quote.job.customerId, event, {
      entityType: 'Job', entityId: quote.jobId, params: amount === undefined ? undefined : { amount: amount.toLocaleString('en-IN') },
    });
    return { ok: true };
  }

  async withdrawQuote(quoteId: string, workerUserId: string) {
    const { count } = await this.prisma.quote.updateMany({
      where: { id: quoteId, status: 'SUBMITTED', worker: { userId: workerUserId } },
      data: { status: 'WITHDRAWN' },
    });
    if (!count) throw notFound('Quote');
    return { ok: true };
  }

  private present<J extends { attachmentKeys: string[]; addressText: string | null; lat: number | null; lng: number | null }>(
    job: J,
    opts: { hideExactLocation?: boolean } = {},
  ) {
    const { attachmentKeys, ...rest } = job;
    const out = { ...rest, attachmentUrls: attachmentKeys.map((k) => this.storage.publicUrl(k)) };
    if (opts.hideExactLocation) {
      // Keep only the last part of the address (area/city) and round coordinates to roughly 1 km.
      out.addressText = job.addressText?.split(',').slice(-2).join(',').trim() ?? null;
      out.lat = job.lat === null ? null : Math.round(job.lat * 100) / 100;
      out.lng = job.lng === null ? null : Math.round(job.lng * 100) / 100;
    }
    return out;
  }
}
