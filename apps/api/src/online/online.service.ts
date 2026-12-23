import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { OnlinePayment, Prisma } from '@prisma/client';
import { GATEWAY_DEFS, type Gateway, type PayOnlineInput } from '@buildom/shared';
import { NotificationsService } from '../common/common.module';
import { badRequest, conflict, notFound, tooMany, unavailable } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { PAYABLE_BOOKING, lockBooking } from '../marketplace/booking-money';
import { GatewaysService } from './gateways.service';

export const PAYABLE_ORDER = ['ACCEPTED', 'ON_THE_WAY', 'DELIVERED'];
const HOUR_MS = 3600_000;
/** Payment links live for an hour, so nothing new can happen to one after this. */
const GIVE_UP_MS = 2 * HOUR_MS;
const STOP_CHECKING_MS = 7 * 24 * HOUR_MS;
const MAX_PER_HOUR = 20;

/** Payments through eSewa and Khalti, from the first tap to the money being recorded. */
@Injectable()
export class OnlineService {
  private readonly logger = new Logger('Online');
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateways: GatewaysService,
    private readonly notifications: NotificationsService,
  ) {}

  async start(userId: string, input: PayOnlineInput, site: string) {
    const gateway = (await this.gateways.available()).find((g) => g.key === input.gateway);
    if (!gateway) throw conflict('GATEWAY_OFF', 'errors.gatewayOff');
    if ((await this.prisma.onlinePayment.count({ where: { userId, createdAt: { gt: new Date(Date.now() - HOUR_MS) } } })) >= MAX_PER_HOUR) {
      throw tooMany('TOO_MANY_PAYMENTS', 'common.somethingWrong');
    }
    const amount = await this.prisma.$transaction((tx) => (input.bookingId ? this.bookingAmount(tx, userId, input) : this.orderAmount(tx, userId, input.orderId!)));
    if (amount < GATEWAY_DEFS[gateway.key].minAmount) throw badRequest('AMOUNT_TOO_SMALL', 'errors.amountTooSmall');

    const p = await this.prisma.onlinePayment.create({
      data: { gateway: gateway.key, test: gateway.test, userId, amount, bookingId: input.bookingId, milestoneId: input.bookingId ? input.milestoneId : undefined, orderId: input.orderId },
    });
    const page = `${site}/api/v1/pay/online/${p.id}`;
    let url = `${page}/open`;
    if (gateway.key === 'KHALTI') {
      try {
        const made = await this.gateways.khaltiStart(p, { site, back: `${page}/return` }, input.bookingId ? 'Booking' : 'Order');
        url = made.url;
        await this.prisma.onlinePayment.update({ where: { id: p.id }, data: { providerRef: made.pidx, payUrl: url } });
      } catch (e) {
        this.logger.error((e as Error).message);
        await this.prisma.onlinePayment.update({ where: { id: p.id }, data: { status: 'FAILED' } });
        throw unavailable('GATEWAY_DOWN', 'errors.gatewayDown');
      }
    }
    return { id: p.id, url, amount };
  }

  private async bookingAmount(tx: Prisma.TransactionClient, userId: string, input: PayOnlineInput) {
    const b = await lockBooking(tx, input.bookingId!);
    if (!b || b.customerId !== userId) throw notFound('Booking');
    b.check(input.amount!, input.milestoneId);
    return input.amount!;
  }

  private async orderAmount(tx: Prisma.TransactionClient, userId: string, orderId: string) {
    const o = await tx.materialOrder.findFirst({ where: { id: orderId, buyerId: userId } });
    if (!o) throw notFound('Order');
    if (!PAYABLE_ORDER.includes(o.status) || o.paidAt) throw conflict('ORDER_CHANGED', 'errors.orderChanged');
    return o.total;
  }

  /** Asks the provider how a payment is doing and records the answer. Safe to call any number of times. */
  async refresh(id: string): Promise<OnlinePayment> {
    const p = await this.prisma.onlinePayment.findUnique({ where: { id } });
    if (!p) throw notFound('Payment');
    // A payment given up on can still turn out to be paid.
    if (p.status !== 'STARTED' && p.status !== 'FAILED') return p;
    let outcome;
    try {
      outcome = await this.gateways.check(p);
    } catch (e) {
      this.logger.warn(`Could not check ${p.gateway} payment ${id}: ${(e as Error).message}`);
      return p;
    }
    if (outcome.state === 'PAID') return this.paid(p, outcome.reference);
    const over = outcome.state === 'FAILED' || outcome.state === 'REFUNDED' || (outcome.state === 'NONE' && Date.now() - p.createdAt.getTime() > GIVE_UP_MS);
    if (over && p.status === 'STARTED') {
      await this.prisma.onlinePayment.updateMany({ where: { id, status: 'STARTED' }, data: { status: 'FAILED' } });
      return this.prisma.onlinePayment.findUniqueOrThrow({ where: { id } });
    }
    return p;
  }

  private async paid(p: OnlinePayment, reference?: string): Promise<OnlinePayment> {
    const done = await this.prisma.$transaction(async (tx) => {
      // Whoever flips the status records the money; the return page, the app and the timer may all arrive at once.
      const { count } = await tx.onlinePayment.updateMany({ where: { id: p.id, status: { in: ['STARTED', 'FAILED'] } }, data: { status: 'PAID', reference: reference || null, paidAt: new Date() } });
      if (!count) return null;
      const counted = p.bookingId ? await this.countForBooking(tx, p, reference) : await this.countForOrder(tx, p);
      // The person paid, but there was nothing left to pay by then. Staff send it back.
      if (!counted) await tx.onlinePayment.update({ where: { id: p.id }, data: { surplus: true } });
      return { payee: counted };
    });
    if (done) {
      const params = { amount: p.amount.toLocaleString('en-IN'), method: GATEWAY_DEFS[p.gateway as Gateway].label };
      const entity = p.bookingId ? { entityType: 'Booking', entityId: p.bookingId } : { entityType: 'Order', entityId: p.orderId! };
      await this.notifications.notify(p.userId, 'payment.done', { ...entity, params });
      if (done.payee) await this.notifications.notify(done.payee, 'payment.online', { ...entity, params });
    }
    return this.prisma.onlinePayment.findUniqueOrThrow({ where: { id: p.id } });
  }

  /** Returns who the money is for, or null when it can't be counted. */
  private async countForBooking(tx: Prisma.TransactionClient, p: OnlinePayment, reference?: string): Promise<string | null> {
    const b = await lockBooking(tx, p.bookingId!);
    if (!b || !PAYABLE_BOOKING.includes(b.status)) return null;
    try {
      b.check(p.amount, p.milestoneId ?? undefined);
    } catch {
      return null;
    }
    await tx.payment.create({
      data: { bookingId: b.id, amount: p.amount, method: p.gateway, reference, status: 'CONFIRMED', settledAt: new Date(), recordedById: p.userId, online: true, onlinePaymentId: p.id, milestoneId: p.milestoneId },
    });
    if (b.planStatus === 'PROPOSED') await tx.booking.update({ where: { id: b.id }, data: { planStatus: 'NONE', milestones: { deleteMany: {} } } });
    return b.worker.userId;
  }

  private async countForOrder(tx: Prisma.TransactionClient, p: OnlinePayment): Promise<string | null> {
    const { count } = await tx.materialOrder.updateMany({
      where: { id: p.orderId!, paidAt: null, total: p.amount, status: { in: ['ACCEPTED', 'ON_THE_WAY', 'DELIVERED'] } },
      data: { paidAt: new Date(), paidMethod: p.gateway },
    });
    if (!count) return null;
    return (await tx.materialOrder.findUniqueOrThrow({ where: { id: p.orderId! }, select: { shop: { select: { userId: true } } } })).shop.userId;
  }

  /** People close the browser before coming back, so the provider is asked again for every open payment. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async recheck() {
    const now = Date.now();
    const open = await this.prisma.onlinePayment.findMany({
      where: { status: 'STARTED', createdAt: { lt: new Date(now - 60_000), gt: new Date(now - STOP_CHECKING_MS) } },
      orderBy: { createdAt: 'desc' }, take: 100, select: { id: true },
    });
    for (const { id } of open) await this.refresh(id).catch((e) => this.logger.error((e as Error).message));
  }
}
