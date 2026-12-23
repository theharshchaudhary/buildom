import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ORDER_ACTIONS,
  ORDER_STATUSES,
  bookingActionSchema,
  createOrderSchema,
  deliveryFeeFor,
  orderActionsFor,
  orderPaidSchema,
  type CreateOrderInput,
  type OrderAction,
} from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, NotRestricted, Roles, type AuthUser } from '../common/auth.decorators';
import { NotificationsService } from '../common/common.module';
import { AppError, badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { ContentService } from '../content/content.service';
import { PromosService } from '../marketing/promos.service';
import { refundDue } from '../online/refunds';
import { ReferralsService } from '../referrals/referrals.service';
import { SettingsService } from '../settings/settings.service';
import { distanceKm } from '../workers/geo';

const OPEN = ['PLACED', 'ACCEPTED', 'ON_THE_WAY'] as const;
const PAYABLE = ['ACCEPTED', 'ON_THE_WAY', 'DELIVERED'] as const;
const listQuery = z.object({ scope: z.enum(['active', 'past']).optional() });
const adminQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  shopId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const include = {
  items: true,
  buyer: { select: { id: true, fullName: true, phone: true } },
  shop: { select: { id: true, name: true, city: true, addressText: true, userId: true, user: { select: { phone: true } } } },
  project: { select: { id: true, name: true } },
  review: { select: { rating: true, comment: true } },
  online: { where: { status: { in: ['PAID', 'REFUNDED'] } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.MaterialOrderInclude;
type Order = Prisma.MaterialOrderGetPayload<{ include: typeof include }>;

/** Buildom can send back what was paid in the app, but not what the shop was paid directly. */
const paidByHand = (o: Order) => !!o.paidAt && !o.online.some((p) => !p.surplus);

/** Orders for building materials. The buyer pays the shop, which marks it as paid, or pays in the app. */
@Controller()
export class OrdersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly referrals: ReferralsService,
    private readonly promos: PromosService,
    private readonly content: ContentService,
  ) {}

  @Roles('CUSTOMER', 'WORKER')
  @NotRestricted()
  @Post('orders')
  async create(@CurrentUser() u: AuthUser, @Body(zod(createOrderSchema)) body: CreateOrderInput) {
    const shop = await this.prisma.shop.findFirst({ where: { id: body.shopId, status: 'APPROVED', isOpen: true, user: { status: 'ACTIVE' } } });
    if (!shop) throw conflict('SHOP_CLOSED', 'errors.shopClosed');
    if (body.projectId && !(await this.prisma.project.findFirst({ where: { id: body.projectId, customerId: u.id }, select: { id: true } }))) throw notFound('Project');

    let { addressText, lat, lng } = body;
    if (body.addressId) {
      const a = await this.prisma.address.findFirst({ where: { id: body.addressId, userId: u.id } });
      if (!a) throw notFound('Address');
      addressText = [[a.line1, a.area, a.city].filter(Boolean).join(', '), addressText].filter(Boolean).join('. ');
      lat ??= a.lat ?? undefined;
      lng ??= a.lng ?? undefined;
    }
    if (lat !== undefined && lng !== undefined && shop.lat !== null && shop.lng !== null && distanceKm(lat, lng, shop.lat, shop.lng) > shop.deliveryKm) {
      throw badRequest('TOO_FAR', 'errors.shopTooFar');
    }

    const products = await this.prisma.product.findMany({ where: { id: { in: body.items.map((i) => i.productId) }, shopId: shop.id, hidden: false, inStock: true } });
    const items = body.items.map((i) => {
      const p = products.find((x) => x.id === i.productId);
      if (!p) throw conflict('OUT_OF_STOCK', 'errors.outOfStock');
      if (i.quantity < p.minQuantity) throw badRequest('BELOW_MINIMUM', 'errors.belowMinimum');
      return { productId: p.id, name: p.name, unit: p.unit, price: p.price, quantity: i.quantity };
    });
    const itemsTotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    if (itemsTotal > 2_000_000_000) throw badRequest('TOO_LARGE', 'errors.tooLarge');
    const deliveryFee = deliveryFeeFor(shop, itemsTotal);
    const full = itemsTotal + deliveryFee;

    const order = await this.prisma.$transaction(async (tx) => {
      // Someone who saw the full price (an app without discounts) pays that. The discount is on the materials only.
      const promo = body.expectedTotal === full && !body.promoCode ? null : await this.promos.take(tx, u.id, 'ORDERS', itemsTotal, body.promoCode);
      const total = full - (promo?.discount ?? 0);
      if (total !== body.expectedTotal) throw conflict('PRICE_CHANGED', 'errors.priceChanged');
      const o = await tx.materialOrder.create({
        data: {
          buyerId: u.id, shopId: shop.id, projectId: body.projectId, addressText, lat, lng, note: body.note,
          itemsTotal, deliveryFee, discount: promo?.discount ?? 0, total, items: { create: items },
        },
        include,
      });
      if (promo) await this.promos.record(tx, u.id, promo, { orderId: o.id });
      return o;
    });
    await this.notifications.notify(shop.userId, 'order.placed', { entityType: 'Order', entityId: order.id, params: { amount: order.total } });
    return this.present(order, 'BUYER');
  }

  @Roles('CUSTOMER', 'WORKER', 'SUPPLIER')
  @Get('orders')
  async list(@CurrentUser() u: AuthUser, @Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const side = u.role === 'SUPPLIER' ? 'SUPPLIER' : 'BUYER';
    const rows = await this.prisma.materialOrder.findMany({
      where: {
        ...(side === 'SUPPLIER' ? { shop: { userId: u.id } } : { buyerId: u.id }),
        ...(q.scope ? { status: q.scope === 'active' ? { in: [...OPEN] } : { notIn: [...OPEN] } } : {}),
      },
      orderBy: { createdAt: 'desc' }, take: 200, include,
    });
    const unread = await this.prisma.message.groupBy({
      by: ['orderId'],
      where: { orderId: { in: rows.map((o) => o.id) }, senderId: { not: u.id }, readAt: null },
      _count: true,
    });
    const waiting = new Map(unread.map((m) => [m.orderId, m._count]));
    return rows.map((o) => ({ ...this.present(o, side), unreadMessages: waiting.get(o.id) ?? 0 }));
  }

  @Roles('CUSTOMER', 'WORKER', 'SUPPLIER')
  @Get('orders/:id')
  async get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const { order, side } = await this.find(u, id);
    const unreadMessages = await this.prisma.message.count({ where: { orderId: id, senderId: { not: u.id }, readAt: null } });
    return { ...this.present(order, side), unreadMessages };
  }

  @Roles('CUSTOMER', 'WORKER', 'SUPPLIER')
  @Post('orders/:id/actions/:action')
  async act(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('action') name: string, @Body(zod(bookingActionSchema)) body: { reason?: string }) {
    const { order, side } = await this.find(u, id);
    if (!Object.hasOwn(ORDER_ACTIONS, name)) throw badRequest('BAD_ACTION');
    const action = name as OrderAction;
    if (!orderActionsFor({ status: order.status, paid: paidByHand(order) }, side).includes(action)) throw this.moved();
    const rule = ORDER_ACTIONS[action];
    const percent = action === 'DELIVER' ? await this.settings.get('materialCommissionPercent') : 0;
    const falls = action === 'REJECT' || action === 'CANCEL';
    const update = this.prisma.materialOrder.updateMany({
      // Checked again here so two people tapping at once can't both win.
      where: { id, status: order.status, ...(falls ? { paidAt: order.paidAt } : {}) },
      data: {
        status: rule.to, statusReason: body.reason || null,
        ...(action === 'ACCEPT' ? { acceptedAt: new Date() } : {}),
        ...(action === 'DELIVER' ? { deliveredAt: new Date(), commissionAmount: Math.round((order.itemsTotal * percent) / 100) } : {}),
      },
    });
    if (!(await update).count) throw this.moved();
    if (falls) await this.promos.release(this.prisma, { orderId: id });
    await this.notifications.notify(side === 'SUPPLIER' ? order.buyerId : order.shop.userId, `order.${rule.to.toLowerCase()}`, {
      entityType: 'Order', entityId: id, params: { shop: order.shop.name },
    });
    if (action === 'DELIVER') await this.referrals.finished(order.buyerId, order.shop.userId);
    return this.get(u, id);
  }

  @Roles('SUPPLIER')
  @Post('orders/:id/paid')
  async paid(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(orderPaidSchema)) body: z.infer<typeof orderPaidSchema>) {
    const { order } = await this.find(u, id);
    await this.content.checkKey('PAYMENT_METHOD', body.method);
    const { count } = await this.prisma.materialOrder.updateMany({ where: { id, paidAt: null, status: { in: [...PAYABLE] } }, data: { paidAt: new Date(), paidMethod: body.method } });
    if (!count) throw this.moved();
    await this.notifications.notify(order.buyerId, 'order.paid', { entityType: 'Order', entityId: id, params: { amount: order.total, shop: order.shop.name } });
    return this.get(u, id);
  }

  @Can('shops', 'work.view')
  @Get('admin/orders')
  async adminList(@Query(zod(adminQuery)) q: z.infer<typeof adminQuery>) {
    const where: Prisma.MaterialOrderWhereInput = { ...(q.status ? { status: q.status } : {}), ...(q.shopId ? { shopId: q.shopId } : {}) };
    const [total, items] = await Promise.all([
      this.prisma.materialOrder.count({ where }),
      this.prisma.materialOrder.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    return { total, items };
  }

  @Can('shops', 'work.view')
  @Get('admin/orders/:id')
  async adminGet(@Param('id') id: string) {
    const order = await this.prisma.materialOrder.findUnique({ where: { id }, include });
    if (!order) throw notFound('Order');
    const due = await this.prisma.onlinePayment.count({ where: { AND: [refundDue, { orderId: id }] } });
    return { ...order, online: order.online.map(({ payUrl: _u, providerRef: _r, ...p }) => p), refundDue: due > 0 };
  }

  private async find(u: AuthUser, id: string): Promise<{ order: Order; side: 'SUPPLIER' | 'BUYER' }> {
    const order = await this.prisma.materialOrder.findUnique({ where: { id }, include });
    if (order && order.buyerId === u.id) return { order, side: 'BUYER' };
    if (order && order.shop.userId === u.id) return { order, side: 'SUPPLIER' };
    throw notFound('Order');
  }

  private moved(): AppError {
    return conflict('ORDER_CHANGED', 'errors.orderChanged');
  }

  /** Phone numbers are shared once the shop accepts, as with bookings. The project is the buyer's business. */
  private present(o: Order, side: 'SUPPLIER' | 'BUYER') {
    const { shop, buyer, project, buyerId: _b, projectId: _p, commissionAmount, commissionPaidAt, online, ...rest } = o;
    const back = online.filter((p) => p.surplus || p.status === 'REFUNDED' || (['REJECTED', 'CANCELLED'].includes(o.status) && !p.paidOutAt));
    const shared = o.acceptedAt !== null;
    return {
      ...rest,
      // Between the shop and Buildom.
      ...(side === 'SUPPLIER' ? { commissionAmount, commissionPaidAt } : {}),
      buyer: { fullName: buyer.fullName, phone: shared ? buyer.phone : null },
      shop: { id: shop.id, name: shop.name, city: shop.city, addressText: shop.addressText, phone: shared ? shop.user.phone : null },
      project: side === 'BUYER' ? project : null,
      paidOnline: online.some((p) => !p.surplus),
      /** Money Buildom sends back to the buyer. */
      refunds: side === 'BUYER' ? back.map((p) => ({ id: p.id, amount: p.amount, method: p.gateway, done: p.status === 'REFUNDED' })) : [],
      availableActions: orderActionsFor({ status: o.status, paid: paidByHand(o) }, side),
      canReview: side === 'BUYER' && o.status === 'DELIVERED' && !o.review,
      canPay: side === 'BUYER' && !o.paidAt && (PAYABLE as readonly string[]).includes(o.status),
      canMarkPaid: side === 'SUPPLIER' && !o.paidAt && (PAYABLE as readonly string[]).includes(o.status),
    };
  }
}
