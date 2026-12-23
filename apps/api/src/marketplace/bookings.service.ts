import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Booking, Prisma } from '@prisma/client';
import {
  availableActions,
  BOOKING_TRANSITIONS,
  canTransition,
  isWithinWorkingHours,
  priceBooking,
  type BookingAction,
  type BookingActor,
  type DirectBookingInput,
  type ReviewInput,
} from '@buildom/shared';
import { may, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { PromosService } from '../marketing/promos.service';
import { refundDue } from '../online/refunds';
import { ReferralsService } from '../referrals/referrals.service';
import { SettingsService } from '../settings/settings.service';
import { MIN_SEARCHABLE_LEVEL } from '../workers/workers.service';
import { CancellationPolicy } from './cancellation.policy';
import { JobsService } from './jobs.service';

const bookingInclude = {
  job: {
    select: {
      id: true,
      title: true,
      description: true,
      addressText: true,
      lat: true,
      lng: true,
      attachmentKeys: true,
      category: { select: { id: true, nameEn: true, nameNe: true, icon: true } },
    },
  },
  customer: { select: { id: true, fullName: true, phone: true } },
  worker: {
    select: {
      id: true,
      userId: true,
      verificationLevel: true,
      ratingAvg: true,
      ratingCount: true,
      user: { select: { fullName: true, phone: true, avatarKey: true } },
    },
  },
  review: { select: { id: true, overall: true } },
} satisfies Prisma.BookingInclude;

/** For money paid in the app: DUE while Buildom still has to send it back, DONE after. */
const refundOf = (o: { id: string; status: string } | undefined, due: Set<string>) => (!o ? null : o.status === 'REFUNDED' ? 'DONE' : due.has(o.id) ? 'DUE' : null);

/** Notification event sent to the *other* party after each action. */
const EVENT_FOR: Record<BookingAction, string> = {
  ACCEPT: 'booking.confirmed',
  REJECT: 'booking.rejected',
  START: 'booking.started',
  COMPLETE: 'booking.completed',
  CANCEL: 'booking.cancelled',
  EXPIRE: 'booking.expired',
  DISPUTE: 'booking.disputed',
  RESOLVE_COMPLETED: 'booking.resolved',
  RESOLVE_CANCELLED: 'booking.resolved',
};

@Injectable()
export class BookingsService {
  private readonly logger = new Logger('Bookings');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly policy: CancellationPolicy,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly referrals: ReferralsService,
    private readonly promos: PromosService,
  ) {}

  private async respondBy() {
    return new Date(Date.now() + (await this.settings.get('providerResponseHours')) * 3600_000);
  }

  // ---------- creating bookings ----------

  /** Customer accepts a quote. Creates a booking that the provider must still approve. */
  async fromQuote(customerId: string, quoteId: string, seenAmount?: number, promoCode?: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: { job: true, worker: { select: { userId: true } } },
    });
    if (!quote || quote.job.customerId !== customerId) throw notFound('Quote');
    if (quote.status !== 'SUBMITTED') throw conflict('QUOTE_NOT_OPEN');
    if (quote.validUntil && quote.validUntil < new Date()) throw conflict('QUOTE_EXPIRED');
    if (quote.job.status !== 'OPEN') throw conflict('JOB_NOT_OPEN');
    // The worker may have changed the price since the customer opened the page.
    if (seenAmount !== undefined && seenAmount !== quote.amount) throw conflict('PRICE_CHANGED', 'errors.priceChanged');
    const respondBy = await this.respondBy();

    const booking = await this.prisma.$transaction(async (tx) => {
      const pending = await tx.booking.count({
        where: { jobId: quote.jobId, status: { in: ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS'] } },
      });
      if (pending) throw conflict('JOB_HAS_ACTIVE_BOOKING');
      const { count } = await tx.quote.updateMany({
        where: { id: quote.id, status: 'SUBMITTED', amount: quote.amount },
        data: { status: 'ACCEPTED', counterAmount: null },
      });
      if (!count) throw conflict('QUOTE_NOT_OPEN');
      const promo = await this.promos.take(tx, customerId, 'BOOKINGS', quote.amount, promoCode);
      const b = await tx.booking.create({
        data: {
          jobId: quote.jobId,
          customerId,
          workerId: quote.workerId,
          quoteId: quote.id,
          agreedAmount: quote.amount,
          discount: promo?.discount ?? 0,
          scheduledAt: quote.job.preferredDate,
          respondBy,
        },
      });
      if (promo) await this.promos.record(tx, customerId, promo, { bookingId: b.id });
      await tx.bookingEvent.create({
        data: { bookingId: b.id, toStatus: 'REQUESTED', action: 'CREATE', actorId: customerId, actorRole: 'CUSTOMER' },
      });
      return b;
    });
    await this.notifications.notify(quote.worker.userId, 'booking.requested', { entityType: 'Booking', entityId: booking.id });
    return this.get(booking.id, { id: customerId, role: 'CUSTOMER' });
  }

  /** Customer books a provider straight from their profile. Creates a direct job and a booking request. */
  async direct(customerId: string, input: DirectBookingInput) {
    const worker = await this.prisma.workerProfile.findFirst({
      where: {
        id: input.targetWorkerId,
        verificationLevel: { gte: MIN_SEARCHABLE_LEVEL },
        user: { status: 'ACTIVE' },
      },
      select: {
        id: true, userId: true, isAvailable: true, skills: { select: { categoryId: true } },
        hourlyRate: true, halfDayRate: true, fullDayRate: true, acceptsEmergency: true,
        workDays: true, workStartHour: true, workEndHour: true,
      },
    });
    if (!worker) throw notFound('Provider');
    if (!worker.isAvailable) throw conflict('PROVIDER_UNAVAILABLE', 'provider.unavailable');
    if (!worker.skills.some((s) => s.categoryId === input.categoryId)) throw badRequest('PROVIDER_LACKS_SKILL');
    const { emergencyFeePercent, emergencyResponseMinutes } = await this.settings.all();
    const { scheduledAt: requestedAt, pricingModel, hours, isEmergency, promoCode, ...jobInput } = input;
    const scheduledAt = isEmergency ? new Date() : requestedAt;
    if (isEmergency) {
      if (!worker.acceptsEmergency) throw conflict('NO_EMERGENCY', 'errors.noEmergency');
    } else {
      if (scheduledAt < new Date()) throw badRequest('SCHEDULE_IN_PAST');
      if (!isWithinWorkingHours(worker, scheduledAt)) throw badRequest('OUTSIDE_WORKING_HOURS', 'errors.outsideHours');
    }
    const price = priceBooking(worker, {
      model: pricingModel,
      hours,
      fixedAmount: input.budgetMax ?? input.budgetMin,
      emergencyPercent: isEmergency ? emergencyFeePercent : 0,
    });
    if (!price) throw badRequest('RATE_NOT_SET', 'errors.rateNotSet');
    const jobData = await this.jobs.resolveJobData(customerId, jobInput);
    const respondBy = isEmergency ? new Date(Date.now() + emergencyResponseMinutes * 60_000) : await this.respondBy();
    if (promoCode && price.total === null) throw badRequest('PROMO', 'errors.noPrice', { promoCode: 'errors.noPrice' });
    const booking = await this.prisma.$transaction(async (tx) => {
      const promo = price.total === null ? null : await this.promos.take(tx, customerId, 'BOOKINGS', price.total, promoCode);
      const job = await tx.job.create({ data: { ...jobData, targetWorkerId: worker.id } });
      const b = await tx.booking.create({
        data: {
          jobId: job.id,
          customerId,
          workerId: worker.id,
          scheduledAt,
          agreedAmount: price.total,
          pricingModel,
          hours: pricingModel === 'HOURLY' ? hours : null,
          isEmergency,
          emergencyFee: price.emergencyFee,
          discount: promo?.discount ?? 0,
          respondBy,
        },
      });
      if (promo) await this.promos.record(tx, customerId, promo, { bookingId: b.id });
      await tx.bookingEvent.create({
        data: { bookingId: b.id, toStatus: 'REQUESTED', action: 'CREATE', actorId: customerId, actorRole: 'CUSTOMER' },
      });
      return b;
    });
    await this.notifications.notify(worker.userId, 'booking.requested', { entityType: 'Booking', entityId: booking.id });
    return this.get(booking.id, { id: customerId, role: 'CUSTOMER' });
  }

  // ---------- reading ----------

  async list(user: AuthUser, scope: 'active' | 'past' | 'all') {
    const statusFilter =
      scope === 'active'
        ? { in: ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'DISPUTED'] as const }
        : scope === 'past'
          ? { in: ['COMPLETED', 'REJECTED', 'EXPIRED', 'CANCELLED'] as const }
          : undefined;
    const owner =
      user.role === 'WORKER' ? { worker: { userId: user.id } } : { customerId: user.id };
    const rows = await this.prisma.booking.findMany({
      where: { ...owner, ...(statusFilter ? { status: { in: [...statusFilter.in] } } : {}) },
      include: bookingInclude,
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    const unread = await this.prisma.message.groupBy({
      by: ['bookingId'],
      where: { bookingId: { in: rows.map((b) => b.id) }, senderId: { not: user.id }, readAt: null },
      _count: true,
    });
    const waiting = new Map(unread.map((m) => [m.bookingId, m._count]));
    return rows.map((b) => ({ ...this.present(b, user), unreadMessages: waiting.get(b.id) ?? 0 }));
  }

  async get(id: string, user: AuthUser) {
    const b = await this.prisma.booking.findUnique({
      where: { id },
      include: { ...bookingInclude, events: { orderBy: { createdAt: 'asc' } }, milestones: { orderBy: { sortOrder: 'asc' } }, payments: { orderBy: { createdAt: 'asc' }, include: { recordedBy: { select: { role: true } } } } },
    });
    if (!b) throw notFound('Booking');
    this.actorFor(b, user); // throws if not a participant
    const unreadMessages = await this.prisma.message.count({ where: { bookingId: id, senderId: { not: user.id }, readAt: null } });
    const online = await this.prisma.onlinePayment.findMany({ where: { bookingId: id, status: { in: ['PAID', 'REFUNDED'] } }, orderBy: { createdAt: 'asc' } });
    const goingBack = new Set((await this.prisma.onlinePayment.findMany({ where: { AND: [refundDue, { bookingId: id }] }, select: { id: true } })).map((p) => p.id));
    return {
      ...this.present(b, user),
      events: b.events,
      payments: b.payments.map(({ recordedBy, recordedById: _, onlinePaymentId, ...p }) => ({
        ...p,
        recordedByRole: recordedBy.role,
        refund: refundOf(online.find((o) => o.id === onlinePaymentId), goingBack),
      })),
      milestones: b.milestones.map((m) => ({
        id: m.id, title: m.title, amount: m.amount, doneAt: m.doneAt,
        recorded: b.payments.filter((p) => p.milestoneId === m.id && p.status !== 'REJECTED').reduce((s, p) => s + p.amount, 0),
        paid: b.payments.filter((p) => p.milestoneId === m.id && p.status === 'CONFIRMED').reduce((s, p) => s + p.amount, 0),
      })),
      // Paid in the app when nothing was left to pay: between the customer and Buildom.
      surplus: b.customerId === user.id || may(user, 'money.view') ? online.filter((o) => o.surplus).map((o) => ({ id: o.id, amount: o.amount, method: o.gateway, refund: refundOf(o, goingBack) })) : [],
      unreadMessages,
    };
  }

  private present(b: Prisma.BookingGetPayload<{ include: typeof bookingInclude }>, user: AuthUser) {
    const actor = this.actorFor(b, user);
    const isParticipantView = actor !== 'ADMIN';
    // Phone numbers are shared only once the provider has accepted.
    const revealContact = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'].includes(b.status);
    return {
      ...b,
      // Between the worker and Buildom.
      commissionAmount: actor === 'CUSTOMER' ? undefined : b.commissionAmount,
      commissionPaidAt: actor === 'CUSTOMER' ? undefined : b.commissionPaidAt,
      customer: { ...b.customer, phone: revealContact || !isParticipantView ? b.customer.phone : null },
      worker: {
        ...b.worker,
        user: { ...b.worker.user, phone: revealContact || !isParticipantView ? b.worker.user.phone : null },
      },
      availableActions: availableActions(b.status, actor),
      canReview: actor === 'CUSTOMER' && b.status === 'COMPLETED' && !b.review,
    };
  }

  private actorFor(b: { customerId: string; worker: { userId: string } }, user: AuthUser): BookingActor {
    if (may(user, 'work.view', 'money.view', 'complaints')) return 'ADMIN';
    if (user.role === 'OPS') throw forbidden('NO_PERMISSION');
    if (user.role === 'CUSTOMER' && b.customerId === user.id) return 'CUSTOMER';
    if (user.role === 'WORKER' && b.worker.userId === user.id) return 'WORKER';
    throw notFound('Booking');
  }

  // ---------- state changes ----------

  async act(id: string, action: BookingAction, user: AuthUser | null, reason?: string) {
    const b = await this.prisma.booking.findUnique({
      where: { id },
      include: { worker: { select: { userId: true } }, job: { select: { id: true, targetWorkerId: true } } },
    });
    if (!b) throw notFound('Booking');
    const actor: BookingActor = user ? this.actorFor(b, user) : 'SYSTEM';
    if (!canTransition(b.status, action, actor)) throw conflict('INVALID_TRANSITION');

    if (action === 'CANCEL') {
      const decision = await this.policy.evaluate(b, actor);
      if (!decision.allowed) throw forbidden('CANCELLATION_NOT_ALLOWED', decision.reason);
    }
    if (action === 'ACCEPT' && b.respondBy < new Date()) throw conflict('REQUEST_EXPIRED');

    const to = BOOKING_TRANSITIONS[action].to;
    const now = new Date();
    const data: Prisma.BookingUpdateManyMutationInput = { status: to, statusReason: reason ?? null };
    if (to === 'CONFIRMED') data.confirmedAt = now;
    if (to === 'IN_PROGRESS') data.startedAt = now;
    // Keep the original completion time if a completed booking was disputed and then resolved.
    if (to === 'COMPLETED' && !b.completedAt) data.completedAt = now;
    if (to === 'CANCELLED') {
      data.cancelledAt = now;
      data.cancelledBy = actor === 'SYSTEM' ? null : actor;
    }

    await this.prisma.$transaction(async (tx) => {
      // Conditional on the status we read, so two racing actions can't both win.
      const { count } = await tx.booking.updateMany({ where: { id, status: b.status }, data });
      if (!count) throw conflict('BOOKING_CHANGED');
      await tx.bookingEvent.create({
        data: { bookingId: id, fromStatus: b.status, toStatus: to, action, actorId: user?.id ?? null, actorRole: actor, note: reason },
      });
      await this.applyJobSideEffects(tx, b, action, actor);
      if (['REJECTED', 'EXPIRED', 'CANCELLED'].includes(to)) await this.promos.release(tx, { bookingId: id });
      if (actor === 'ADMIN') await this.activity.log(user!.id, `booking.${action.toLowerCase()}`, 'Booking', id, { reason }, tx);
    });

    const recipients = [b.customerId, b.worker.userId].filter((uid) => uid !== user?.id);
    for (const uid of recipients) {
      await this.notifications.notify(uid, EVENT_FOR[action], { entityType: 'Booking', entityId: id });
    }
    if (to === 'COMPLETED') await this.referrals.finished(b.customerId, b.worker.userId);
    if (action === 'COMPLETE') {
      await this.notifications.notify(b.customerId, 'review.requested', { entityType: 'Booking', entityId: id });
    }
    return user ? this.get(id, user) : { id, status: to };
  }

  /** Keeps the job, its quotes and the worker's stats in step with the booking. */
  private async applyJobSideEffects(
    tx: Prisma.TransactionClient,
    b: Booking & { job: { id: string; targetWorkerId: string | null } },
    action: BookingAction,
    actor: BookingActor,
  ) {
    const isDirect = b.job.targetWorkerId !== null;
    switch (action) {
      case 'ACCEPT':
        await tx.job.update({ where: { id: b.jobId }, data: { status: 'BOOKED' } });
        await tx.quote.updateMany({ where: { jobId: b.jobId, status: 'SUBMITTED' }, data: { status: 'DECLINED' } });
        break;
      case 'COMPLETE':
      case 'RESOLVE_COMPLETED':
        await tx.job.update({ where: { id: b.jobId }, data: { status: 'CLOSED' } });
        // completedAt is set once, so a dispute-then-resolve doesn't count the job twice.
        if (!b.completedAt) {
          await tx.workerProfile.update({ where: { id: b.workerId }, data: { jobsCompleted: { increment: 1 } } });
          const percent = await this.settings.get('commissionPercent');
          // Read again: the price may have changed since this action loaded the booking.
          const { agreedAmount } = await tx.booking.findUniqueOrThrow({ where: { id: b.id }, select: { agreedAmount: true } });
          await tx.booking.update({ where: { id: b.id }, data: { commissionAmount: Math.round(((agreedAmount ?? 0) * percent) / 100) } });
        }
        break;
      case 'REJECT':
      case 'EXPIRE':
      case 'CANCEL':
      case 'RESOLVE_CANCELLED': {
        // The customer cancelling ends the job. If the provider drops out, a marketplace
        // job goes back to OPEN so the customer can accept another quote.
        const customerEnded = actor === 'CUSTOMER' || action === 'RESOLVE_CANCELLED';
        const status = customerEnded || isDirect ? 'CANCELLED' : 'OPEN';
        await tx.job.update({ where: { id: b.jobId }, data: { status } });
        // A completed job that was disputed and then cancelled no longer counts.
        if (action === 'RESOLVE_CANCELLED' && b.completedAt) {
          await tx.workerProfile.update({ where: { id: b.workerId }, data: { jobsCompleted: { decrement: 1 } } });
          if (!b.commissionPaidAt) await tx.booking.update({ where: { id: b.id }, data: { commissionAmount: 0 } });
        }
        if (b.quoteId && !customerEnded) {
          await tx.quote.update({ where: { id: b.quoteId }, data: { status: 'WITHDRAWN' } });
        }
        break;
      }
      default:
        break;
    }
  }

  /** Booking requests the provider never answered expire automatically. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async expireStaleRequests() {
    const stale = await this.prisma.booking.findMany({
      where: { status: 'REQUESTED', respondBy: { lt: new Date() } },
      select: { id: true },
      take: 200,
    });
    for (const { id } of stale) {
      try {
        await this.act(id, 'EXPIRE', null, 'Provider did not respond in time');
      } catch (e) {
        this.logger.warn(`Could not expire booking ${id}: ${(e as Error).message}`);
      }
    }
    if (stale.length) this.logger.log(`Expired ${stale.length} unanswered booking request(s)`);
  }

  // ---------- reviews ----------

  /** Reviews can only be left by the customer of a completed booking, once (anti-fraud, req. 3.10). */
  async review(bookingId: string, customerId: string, input: ReviewInput) {
    const b = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { review: true } });
    if (!b || b.customerId !== customerId) throw notFound('Booking');
    if (b.status !== 'COMPLETED') throw conflict('BOOKING_NOT_COMPLETED');
    if (b.review) throw conflict('ALREADY_REVIEWED');

    const overall =
      Math.round(
        ((input.quality + input.timeliness + input.professionalism + input.communication + input.value) / 5) * 10,
      ) / 10;

    return this.prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: { ...input, overall, bookingId, authorId: customerId, workerId: b.workerId },
      });
      await recomputeRating(tx, b.workerId);
      return review;
    });
  }
}

/** Recalculates a worker's average from visible reviews. Also used when admins hide a review. */
export async function recomputeRating(tx: Prisma.TransactionClient, workerId: string) {
  const agg = await tx.review.aggregate({
    where: { workerId, hidden: false },
    _avg: { overall: true },
    _count: true,
  });
  await tx.workerProfile.update({
    where: { id: workerId },
    data: { ratingAvg: agg._avg.overall ?? 0, ratingCount: agg._count },
  });
}
