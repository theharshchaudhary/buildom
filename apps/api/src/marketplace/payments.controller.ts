import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { paymentSchema, priceChangeSchema, promoDiscount, replan, translate, type PaymentInput, type PriceChangeInput } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { NotificationsService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { ContentService } from '../content/content.service';
import { SettingsService } from '../settings/settings.service';
import { lockBooking } from './booking-money';
import { BookingsService } from './bookings.service';

const listQuery = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

/**
 * Money people pay each other directly: both sides agree here on what was paid.
 * Payments inside the app are in online/, and stages in plan.controller.ts.
 */
@Controller()
export class PaymentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly notifications: NotificationsService,
    private readonly content: ContentService,
    private readonly settings: SettingsService,
  ) {}

  private async locked(tx: Prisma.TransactionClient, id: string, u: AuthUser) {
    const b = await lockBooking(tx, id);
    if (!b || (b.customerId !== u.id && b.worker.userId !== u.id)) throw notFound('Booking');
    return b;
  }

  // ---------- payments ----------

  /** A customer's record waits for the worker to confirm it. What a worker says they received counts at once. */
  @Roles('CUSTOMER', 'WORKER')
  @Post('bookings/:id/payments')
  async record(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(paymentSchema)) body: PaymentInput) {
    const byWorker = u.role === 'WORKER';
    await this.content.checkKey('PAYMENT_METHOD', body.method);
    const other = await this.prisma.$transaction(async (tx) => {
      const b = await this.locked(tx, id, u);
      b.check(body.amount, body.milestoneId);
      await tx.payment.create({
        data: { ...body, bookingId: id, recordedById: u.id, status: byWorker ? 'CONFIRMED' : 'PENDING', settledAt: byWorker ? new Date() : null },
      });
      // Suggested stages were for the amount left before this payment.
      if (b.planStatus === 'PROPOSED') await tx.booking.update({ where: { id }, data: { planStatus: 'NONE', milestones: { deleteMany: {} } } });
      return byWorker ? b.customerId : b.worker.userId;
    });
    await this.notifications.notify(other, byWorker ? 'payment.received' : 'payment.recorded', {
      entityType: 'Booking', entityId: id, params: { amount: body.amount.toLocaleString('en-IN') },
    });
    return this.bookings.get(id, u);
  }

  @Roles('WORKER')
  @Post('payments/:id/confirm')
  confirm(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.settle(id, u, 'CONFIRMED');
  }

  @Roles('WORKER')
  @Post('payments/:id/reject')
  reject(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.settle(id, u, 'REJECTED');
  }

  private async settle(id: string, u: AuthUser, status: 'CONFIRMED' | 'REJECTED') {
    const p = await this.prisma.payment.findFirst({
      where: { id, booking: { worker: { userId: u.id } } },
      include: { booking: { select: { id: true, customerId: true } } },
    });
    if (!p) throw notFound('Payment');
    const { count } = await this.prisma.payment.updateMany({ where: { id, status: 'PENDING' }, data: { status, settledAt: new Date() } });
    if (!count) throw conflict('PAYMENT_SETTLED');
    await this.notifications.notify(p.booking.customerId, status === 'CONFIRMED' ? 'payment.received' : 'payment.rejected', {
      entityType: 'Booking', entityId: p.booking.id, params: { amount: p.amount.toLocaleString('en-IN') },
    });
    return this.bookings.get(p.booking.id, u);
  }

  // ---------- changing the price of a booking ----------

  /** The worker finds more (or less) work than expected and suggests a new price. */
  @Roles('WORKER')
  @Post('bookings/:id/price')
  async propose(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(priceChangeSchema)) body: PriceChangeInput) {
    const customerId = await this.prisma.$transaction(async (tx) => {
      const b = await this.locked(tx, id, u);
      const open = ['CONFIRMED', 'IN_PROGRESS'].includes(b.status) || (b.status === 'COMPLETED' && b.agreedAmount === null);
      if (!open) throw conflict('PRICE_LOCKED');
      if (body.amount < b.recorded) throw badRequest('BELOW_PAID', 'errors.belowPaid');
      await tx.booking.update({ where: { id }, data: { proposedAmount: body.amount, proposedReason: body.reason ?? null } });
      return b.customerId;
    });
    await this.notifications.notify(customerId, 'booking.price_proposed', {
      entityType: 'Booking', entityId: id, params: { amount: body.amount.toLocaleString('en-IN') },
    });
    return this.bookings.get(id, u);
  }

  /** `amount` is the price the customer saw, so a change made meanwhile is never accepted by accident. */
  @Roles('CUSTOMER')
  @Post('bookings/:id/price/accept')
  async accept(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(priceChangeSchema)) body: PriceChangeInput) {
    const percent = await this.settings.get('commissionPercent');
    const workerUserId = await this.prisma.$transaction(async (tx) => {
      const b = await this.locked(tx, id, u);
      if (b.proposedAmount === null || b.proposedAmount !== body.amount) throw conflict('PRICE_CHANGED', 'errors.priceChanged');
      if (!['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status)) throw conflict('PRICE_LOCKED');
      // A lower price can bring a smaller discount, or none if it is now under the minimum.
      const discount = b.promoUse && !b.promoUse.voided && !b.promoUse.paidOutAt ? Math.min(b.discount, promoDiscount(b.promoUse.promo, b.proposedAmount)) : Math.min(b.discount, b.proposedAmount - 1);
      const payable = b.proposedAmount - discount;
      if (payable < b.recorded) throw badRequest('BELOW_PAID', 'errors.belowPaid');
      if (b.promoUse && discount !== b.discount) await tx.promoUse.update({ where: { id: b.promoUse.id }, data: { amount: discount, ...(discount ? {} : { voided: true }) } });
      if (b.planStatus === 'ACTIVE') {
        const stages = b.milestones.map((m) => ({ id: m.id, amount: m.amount, recorded: b.recordedFor(m.id) }));
        const { amounts, extra } = replan(stages, payable - b.recordedFor(null));
        for (const s of stages) {
          if (amounts[s.id] === 0) await tx.milestone.delete({ where: { id: s.id } });
          else if (amounts[s.id] !== s.amount) await tx.milestone.update({ where: { id: s.id }, data: { amount: amounts[s.id] } });
        }
        if (extra) {
          const { locale } = await tx.user.findUniqueOrThrow({ where: { id: u.id }, select: { locale: true } });
          const title = b.proposedReason?.slice(0, 80) || translate(locale === 'ne' ? 'ne' : 'en', 'plan.extra');
          await tx.milestone.create({ data: { bookingId: id, title, amount: extra, sortOrder: 1 + Math.max(0, ...b.milestones.map((m) => m.sortOrder)) } });
        }
      }
      await tx.booking.update({
        where: { id },
        data: {
          agreedAmount: b.proposedAmount,
          discount,
          ...(b.planStatus === 'PROPOSED' ? { planStatus: 'NONE', milestones: { deleteMany: {} } } : {}),
          proposedAmount: null,
          proposedReason: null,
          ...(b.status === 'COMPLETED' ? { commissionAmount: Math.round((b.proposedAmount * percent) / 100) } : {}),
        },
      });
      return b.worker.userId;
    });
    await this.notifications.notify(workerUserId, 'booking.price_accepted', { entityType: 'Booking', entityId: id });
    return this.bookings.get(id, u);
  }

  @Roles('CUSTOMER')
  @Post('bookings/:id/price/decline')
  async decline(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const workerUserId = await this.prisma.$transaction(async (tx) => {
      const b = await this.locked(tx, id, u);
      if (b.proposedAmount === null) throw conflict('PRICE_CHANGED', 'errors.priceChanged');
      await tx.booking.update({ where: { id }, data: { proposedAmount: null, proposedReason: null } });
      return b.worker.userId;
    });
    await this.notifications.notify(workerUserId, 'booking.price_declined', { entityType: 'Booking', entityId: id });
    return this.bookings.get(id, u);
  }

  // ---------- staff ----------

  @Can('money.view')
  @Get('admin/payments')
  async list(@Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const where: Prisma.PaymentWhereInput = q.status ? { status: q.status } : {};
    const [total, items] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          milestone: { select: { title: true } },
          booking: {
            select: {
              id: true, agreedAmount: true, discount: true, job: { select: { title: true } },
              customer: { select: { id: true, fullName: true } },
              worker: { select: { user: { select: { id: true, fullName: true } } } },
            },
          },
        },
      }),
    ]);
    return { total, items };
  }
}
