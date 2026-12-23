import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { paymentSchema, priceChangeSchema, type PaymentInput, type PriceChangeInput } from '@buildom/shared';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { SettingsService } from '../settings/settings.service';
import { BookingsService } from './bookings.service';

const PAYABLE = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'];
const listQuery = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const collectSchema = z.object({ amount: z.number().int().min(1), reference: z.string().trim().max(120).optional() });

/**
 * Money between a customer and a worker. Buildom does not hold any of it: people pay
 * each other directly and both sides agree here on what was paid.
 */
@Controller()
export class PaymentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
    private readonly settings: SettingsService,
  ) {}

  /** Locks the booking so two payments or price changes can't be checked against the same old total. */
  private async locked(tx: Prisma.TransactionClient, id: string, u: AuthUser) {
    await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${id} FOR UPDATE`;
    const b = await tx.booking.findUnique({
      where: { id },
      include: { worker: { select: { userId: true } }, payments: { where: { status: { not: 'REJECTED' } } } },
    });
    if (!b || (b.customerId !== u.id && b.worker.userId !== u.id)) throw notFound('Booking');
    return { ...b, recorded: b.payments.reduce((s, p) => s + p.amount, 0) };
  }

  // ---------- payments ----------

  /** A customer's record waits for the worker to confirm it. What a worker says they received counts at once. */
  @Roles('CUSTOMER', 'WORKER')
  @Post('bookings/:id/payments')
  async record(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(paymentSchema)) body: PaymentInput) {
    const byWorker = u.role === 'WORKER';
    const other = await this.prisma.$transaction(async (tx) => {
      const b = await this.locked(tx, id, u);
      if (!PAYABLE.includes(b.status)) throw conflict('BOOKING_NOT_PAYABLE');
      if (b.agreedAmount === null) throw conflict('NO_PRICE', 'errors.noPrice');
      if (b.recorded + body.amount > b.agreedAmount) throw badRequest('OVERPAID', 'errors.overpaid');
      await tx.payment.create({
        data: { ...body, bookingId: id, recordedById: u.id, status: byWorker ? 'CONFIRMED' : 'PENDING', settledAt: byWorker ? new Date() : null },
      });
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
      if (b.proposedAmount < b.recorded) throw badRequest('BELOW_PAID', 'errors.belowPaid');
      await tx.booking.update({
        where: { id },
        data: {
          agreedAmount: b.proposedAmount,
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

  @Roles('ADMIN', 'OPS')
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
          booking: {
            select: {
              id: true, agreedAmount: true, job: { select: { title: true } },
              customer: { select: { id: true, fullName: true } },
              worker: { select: { user: { select: { id: true, fullName: true } } } },
            },
          },
        },
      }),
    ]);
    return { total, items };
  }

  /** What each worker owes Buildom on completed bookings. */
  @Roles('ADMIN', 'OPS')
  @Get('admin/commission')
  async commission() {
    const shopOwed = { status: 'DELIVERED', commissionAmount: { gt: 0 } } as const;
    const owed = { status: 'COMPLETED', commissionAmount: { gt: 0 } } as const;
    const [due, collected, confirmed, shopDue, shopCollected] = await Promise.all([
      this.prisma.booking.groupBy({ by: ['workerId'], where: { ...owed, commissionPaidAt: null }, _sum: { commissionAmount: true }, _count: true }),
      this.prisma.booking.aggregate({ where: { commissionPaidAt: { not: null } }, _sum: { commissionAmount: true } }),
      this.prisma.payment.aggregate({ where: { status: 'CONFIRMED' }, _sum: { amount: true } }),
      this.prisma.materialOrder.groupBy({ by: ['shopId'], where: { ...shopOwed, commissionPaidAt: null }, _sum: { commissionAmount: true }, _count: true }),
      this.prisma.materialOrder.aggregate({ where: { commissionPaidAt: { not: null } }, _sum: { commissionAmount: true } }),
    ]);
    const shops = new Map(
      (await this.prisma.shop.findMany({ where: { id: { in: shopDue.map((d) => d.shopId) } }, select: { id: true, name: true, user: { select: { phone: true } } } })).map((s) => [s.id, s]),
    );
    const shopRows = shopDue
      .map((d) => ({ shopId: d.shopId, name: shops.get(d.shopId)!.name, phone: shops.get(d.shopId)!.user.phone, orders: d._count, amount: d._sum.commissionAmount ?? 0 }))
      .sort((a, b) => b.amount - a.amount);
    const workers = await this.prisma.workerProfile.findMany({
      where: { id: { in: due.map((d) => d.workerId) } },
      select: { id: true, user: { select: { id: true, fullName: true, phone: true } } },
    });
    const byId = new Map(workers.map((w) => [w.id, w.user]));
    const rows = due
      .map((d) => ({ workerId: d.workerId, user: byId.get(d.workerId)!, bookings: d._count, amount: d._sum.commissionAmount ?? 0 }))
      .sort((a, b) => b.amount - a.amount);
    return {
      totals: {
        due: [...rows, ...shopRows].reduce((s, r) => s + r.amount, 0),
        collected: (collected._sum.commissionAmount ?? 0) + (shopCollected._sum.commissionAmount ?? 0),
        paidToWorkers: confirmed._sum.amount ?? 0,
      },
      rows,
      shops: shopRows,
    };
  }

  /** Marks everything a worker owes as paid. `amount` must match, in case a job finished meanwhile. */
  @Roles('ADMIN')
  @Post('admin/commission/:workerId/collect')
  async collect(@CurrentUser() admin: AuthUser, @Param('workerId') workerId: string, @Body(zod(collectSchema)) body: z.infer<typeof collectSchema>) {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.booking.findMany({
        where: { workerId, status: 'COMPLETED', commissionAmount: { gt: 0 }, commissionPaidAt: null },
        select: { id: true, commissionAmount: true },
      });
      if (rows.reduce((s, r) => s + r.commissionAmount, 0) !== body.amount) throw conflict('AMOUNT_CHANGED');
      const { count } = await tx.booking.updateMany({ where: { id: { in: rows.map((r) => r.id) }, commissionPaidAt: null }, data: { commissionPaidAt: new Date() } });
      if (count !== rows.length) throw conflict('AMOUNT_CHANGED');
      await this.activity.log(admin.id, 'commission.collected', 'WorkerProfile', workerId, { amount: body.amount, reference: body.reference }, tx);
    });
    return { ok: true };
  }

  @Roles('ADMIN')
  @Post('admin/commission/shops/:shopId/collect')
  async collectFromShop(@CurrentUser() admin: AuthUser, @Param('shopId') shopId: string, @Body(zod(collectSchema)) body: z.infer<typeof collectSchema>) {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.materialOrder.findMany({
        where: { shopId, status: 'DELIVERED', commissionAmount: { gt: 0 }, commissionPaidAt: null },
        select: { id: true, commissionAmount: true },
      });
      if (rows.reduce((s, r) => s + r.commissionAmount, 0) !== body.amount) throw conflict('AMOUNT_CHANGED');
      const { count } = await tx.materialOrder.updateMany({ where: { id: { in: rows.map((r) => r.id) }, commissionPaidAt: null }, data: { commissionPaidAt: new Date() } });
      if (count !== rows.length) throw conflict('AMOUNT_CHANGED');
      await this.activity.log(admin.id, 'commission.collected', 'Shop', shopId, { amount: body.amount, reference: body.reference }, tx);
    });
    return { ok: true };
  }
}
