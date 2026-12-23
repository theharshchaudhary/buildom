import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { shopReviewSchema, type ShopReviewInput } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Public, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
const adminQuery = pageQuery.extend({ show: z.enum(['visible', 'low', 'hidden']).default('visible') });
const hideSchema = z.object({ reason: z.string().trim().min(3).max(500) });

/** Star ratings of shops. Only the buyer of a delivered order can leave one, once. */
@Controller()
export class ShopReviewsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  @Roles('CUSTOMER', 'WORKER')
  @Post('orders/:id/review')
  async create(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(shopReviewSchema)) body: ShopReviewInput) {
    const order = await this.prisma.materialOrder.findFirst({ where: { id, buyerId: u.id }, include: { review: true, shop: { select: { userId: true } }, buyer: { select: { fullName: true } } } });
    if (!order) throw notFound('Order');
    if (order.status !== 'DELIVERED' || order.review) throw conflict('CANNOT_REVIEW', 'errors.orderChanged');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.shopReview.create({ data: { orderId: id, shopId: order.shopId, authorId: u.id, rating: body.rating, comment: body.comment || null } });
        await this.recompute(tx, order.shopId);
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw conflict('CANNOT_REVIEW', 'errors.orderChanged');
      throw e;
    }
    await this.notifications.notify(order.shop.userId, 'shop.reviewed', { entityType: 'Order', entityId: id, params: { stars: body.rating, name: order.buyer.fullName.split(' ')[0] } });
    return { ok: true };
  }

  @Public()
  @Get('shops/:id/reviews')
  async list(@Param('id') shopId: string, @Query(zod(pageQuery)) q: z.infer<typeof pageQuery>) {
    const where = { shopId, hidden: false };
    const [total, items] = await Promise.all([
      this.prisma.shopReview.count({ where }),
      this.prisma.shopReview.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { author: { select: { fullName: true } } } }),
    ]);
    return {
      total, page: q.page, pageSize: q.pageSize,
      // First name only, as with worker reviews.
      items: items.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, authorName: r.author.fullName.split(' ')[0] })),
    };
  }

  @Can('work.view', 'reviews')
  @Get('admin/shop-reviews')
  async adminList(@Query(zod(adminQuery)) q: z.infer<typeof adminQuery>) {
    const where: Prisma.ShopReviewWhereInput = q.show === 'low' ? { hidden: false, rating: { lt: 3 } } : { hidden: q.show === 'hidden' };
    const [total, items] = await Promise.all([
      this.prisma.shopReview.count({ where }),
      this.prisma.shopReview.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
        include: { author: { select: { id: true, fullName: true } }, shop: { select: { id: true, name: true } } },
      }),
    ]);
    return { total, items };
  }

  @Can('reviews')
  @Post('admin/shop-reviews/:id/hide')
  @HttpCode(200)
  async hide(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(hideSchema)) body: z.infer<typeof hideSchema>) {
    await this.setHidden(id, true);
    await this.activity.log(admin.id, 'review.hide', 'ShopReview', id, { reason: body.reason });
    return { id, hidden: true };
  }

  @Can('reviews')
  @Post('admin/shop-reviews/:id/show')
  @HttpCode(200)
  async show(@CurrentUser() admin: AuthUser, @Param('id') id: string) {
    await this.setHidden(id, false);
    await this.activity.log(admin.id, 'review.show', 'ShopReview', id);
    return { id, hidden: false };
  }

  private async setHidden(id: string, hidden: boolean) {
    const r = await this.prisma.shopReview.findUnique({ where: { id }, select: { shopId: true } });
    if (!r) throw notFound('Review');
    await this.prisma.$transaction(async (tx) => {
      await tx.shopReview.update({ where: { id }, data: { hidden } });
      await this.recompute(tx, r.shopId);
    });
  }

  /** Average of the visible reviews. */
  private async recompute(tx: Prisma.TransactionClient, shopId: string) {
    const agg = await tx.shopReview.aggregate({ where: { shopId, hidden: false }, _avg: { rating: true }, _count: true });
    await tx.shop.update({ where: { id: shopId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
  }
}
