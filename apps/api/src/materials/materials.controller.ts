import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Prisma, Product } from '@prisma/client';
import { SHOP_STATUSES, productSchema, productSearchSchema, shopSchema, type ProductInput, type ProductSearchInput, type ShopInput } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Public, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, MAX_UPLOAD_BYTES, NotificationsService, StorageService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { ContentService } from '../content/content.service';
import { dueToShop } from '../online/refunds';
import { SettingsService } from '../settings/settings.service';
import { distanceKm } from '../workers/geo';

const MAX_PRODUCTS = 500;
const newest = { createdAt: 'desc' } as const;
const shopsQuery = z.object({
  status: z.enum(SHOP_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const decisionSchema = z
  .object({ decision: z.enum(['APPROVE', 'REJECT']), note: z.string().trim().max(500).optional() })
  .refine((d) => d.decision === 'APPROVE' || d.note, { message: 'errors.required', path: ['note'] });
const hiddenSchema = z.object({ hidden: z.boolean() });

/** What buyers may see. */
const LIVE_SHOP = { status: 'APPROVED', isOpen: true, user: { status: 'ACTIVE' } } satisfies Prisma.ShopWhereInput;
const cardShop = { select: { id: true, name: true, city: true, lat: true, lng: true, deliveryKm: true, ratingAvg: true, ratingCount: true } } as const;

/** Suppliers' shops and products: browsing, the supplier's own side, and staff checks. */
@Controller()
export class MaterialsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly content: ContentService,
    private readonly settings: SettingsService,
  ) {}

  // ---------- buyers ----------

  @Public()
  @Get('materials')
  async search(@Query(zod(productSearchSchema)) q: ProductSearchInput) {
    const contains = q.q ? { contains: q.q, mode: 'insensitive' as const } : undefined;
    const where: Prisma.ProductWhereInput = {
      hidden: false,
      inStock: true,
      shop: LIVE_SHOP,
      ...(q.category ? { category: q.category } : {}),
      ...(contains ? { OR: [{ name: contains }, { description: contains }, { shop: { name: contains } }] } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where, include: { shop: cardShop }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
        orderBy: q.sort === 'price' ? [{ price: 'asc' }, { id: 'asc' }] : [newest, { id: 'asc' }],
      }),
    ]);
    return {
      total, page: q.page, pageSize: q.pageSize,
      items: items.map(({ shop, ...p }) => {
        const km = q.lat !== undefined && q.lng !== undefined && shop.lat !== null && shop.lng !== null ? distanceKm(q.lat, q.lng, shop.lat, shop.lng) : null;
        return {
          ...this.present(p),
          shop: { id: shop.id, name: shop.name, city: shop.city, ratingAvg: shop.ratingAvg, ratingCount: shop.ratingCount },
          distanceKm: km === null ? null : Math.round(km * 10) / 10,
          delivers: km === null ? null : km <= shop.deliveryKm,
        };
      }),
    };
  }

  /** Out-of-stock products stay listed so buyers see they exist. The PAN is for staff only. */
  @Public()
  @Get('shops/:id')
  async shop(@Param('id') id: string) {
    const s = await this.prisma.shop.findFirst({
      where: { id, ...LIVE_SHOP },
      select: {
        id: true, name: true, about: true, city: true, addressText: true, deliveryKm: true, deliveryFee: true, freeDeliveryFrom: true, ratingAvg: true, ratingCount: true,
        products: { where: { hidden: false }, orderBy: [{ category: 'asc' }, { name: 'asc' }] },
      },
    });
    if (!s) throw notFound('Shop');
    return { ...s, products: s.products.map((p) => this.present(p)) };
  }

  // ---------- supplier ----------

  @Roles('SUPPLIER')
  @Get('shop')
  async mine(@CurrentUser() u: AuthUser) {
    const { products, ...s } = await this.prisma.shop.findUniqueOrThrow({ where: { userId: u.id }, include: { products: { orderBy: newest } } });
    const due = await this.prisma.materialOrder.aggregate({ where: { shopId: s.id, status: 'DELIVERED', commissionPaidAt: null }, _sum: { commissionAmount: true } });
    const hold = await this.settings.get('holdOnlineUntilDone');
    const inApp = (where: Prisma.OnlinePaymentWhereInput) => this.prisma.onlinePayment.aggregate({ where, _sum: { amount: true } }).then((r) => r._sum.amount ?? 0);
    const mine = { order: { shopId: s.id } };
    const [ready, all, promos] = await Promise.all([
      inApp({ AND: [dueToShop(hold), mine] }),
      inApp({ AND: [dueToShop(false), mine] }),
      this.prisma.promoUse.aggregate({ where: { voided: false, paidOutAt: null, order: { shopId: s.id, status: 'DELIVERED' } }, _sum: { amount: true } }),
    ]);
    return { ...s, commissionDue: due._sum.commissionAmount ?? 0, payoutDue: ready + (promos._sum.amount ?? 0), onHold: all - ready, products: products.map((p) => ({ ...this.present(p), hidden: p.hidden })) };
  }

  /** Saving sends a new shop to staff. So does changing the name or PAN they checked. */
  @Roles('SUPPLIER')
  @Put('shop')
  async save(@CurrentUser() u: AuthUser, @Body(zod(shopSchema)) body: ShopInput) {
    const old = await this.own(u);
    const recheck = old.status !== 'APPROVED' || old.name !== body.name || old.panNo !== body.panNo;
    await this.prisma.shop.update({ where: { id: old.id }, data: { ...body, ...(recheck ? { status: 'PENDING', statusNote: null } : {}) } });
    if (recheck && old.status !== 'PENDING') await this.activity.log(u.id, 'shop.submitted', 'Shop', old.id);
    return this.mine(u);
  }

  @Roles('SUPPLIER')
  @Post('shop/products')
  async addProduct(@CurrentUser() u: AuthUser, @Body(zod(productSchema)) body: ProductInput) {
    const shop = await this.own(u);
    await this.content.checkKey('MATERIAL', body.category);
    if ((await this.prisma.product.count({ where: { shopId: shop.id } })) >= MAX_PRODUCTS) throw conflict('TOO_MANY_PRODUCTS');
    return this.present(await this.prisma.product.create({ data: { ...body, shopId: shop.id } }));
  }

  @Roles('SUPPLIER')
  @Patch('shop/products/:id')
  async editProduct(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(productSchema)) body: ProductInput) {
    const p = await this.ownProduct(u, id);
    await this.content.checkKey('MATERIAL', body.category, p.category);
    return this.present(await this.prisma.product.update({ where: { id: p.id }, data: { ...body, description: body.description ?? null } }));
  }

  @Roles('SUPPLIER')
  @Post('shop/products/:id/photo')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async productPhoto(@CurrentUser() u: AuthUser, @Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    const p = await this.ownProduct(u, id);
    const { key } = await this.storage.save(file, 'public', 'products');
    return this.present(await this.prisma.product.update({ where: { id: p.id }, data: { imageKey: key } }));
  }

  /** Past orders keep their own copy of the name and price. */
  @Roles('SUPPLIER')
  @Delete('shop/products/:id')
  async removeProduct(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const p = await this.ownProduct(u, id);
    await this.prisma.product.delete({ where: { id: p.id } });
    return { ok: true };
  }

  // ---------- staff ----------

  @Can('shops')
  @Get('admin/shops')
  async adminShops(@Query(zod(shopsQuery)) q: z.infer<typeof shopsQuery>) {
    const contains = q.q ? { contains: q.q, mode: 'insensitive' as const } : undefined;
    const where: Prisma.ShopWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(contains ? { OR: [{ name: contains }, { user: { fullName: contains } }] } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.shop.count({ where }),
      this.prisma.shop.findMany({
        where, orderBy: q.status === 'PENDING' ? { updatedAt: 'asc' } : { updatedAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
        include: { user: { select: { id: true, fullName: true, phone: true } }, _count: { select: { products: true, orders: true } } },
      }),
    ]);
    return { total, items };
  }

  @Can('shops')
  @Get('admin/shops/:id')
  async adminShop(@Param('id') id: string) {
    const s = await this.prisma.shop.findUnique({
      where: { id },
      include: { user: { select: { id: true, fullName: true, phone: true, status: true } }, products: { orderBy: newest }, _count: { select: { orders: true } } },
    });
    if (!s) throw notFound('Shop');
    return { ...s, products: s.products.map((p) => ({ ...this.present(p), hidden: p.hidden })) };
  }

  @Can('shops')
  @Post('admin/shops/:id/decision')
  async decide(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(decisionSchema)) body: z.infer<typeof decisionSchema>) {
    const shop = await this.prisma.shop.findUnique({ where: { id } });
    if (!shop) throw notFound('Shop');
    if (shop.status === 'DRAFT') throw badRequest('SHOP_NOT_READY');
    const approve = body.decision === 'APPROVE';
    const updated = await this.prisma.shop.update({ where: { id }, data: { status: approve ? 'APPROVED' : 'REJECTED', statusNote: approve ? null : body.note } });
    await this.activity.log(staff.id, approve ? 'shop.approve' : 'shop.reject', 'Shop', id, { reason: body.note });
    await this.notifications.notify(shop.userId, approve ? 'shop.approved' : 'shop.rejected', { entityType: 'Shop', entityId: id, params: { note: body.note ?? '' } });
    return { id, status: updated.status };
  }

  @Can('shops')
  @Post('admin/products/:id/hidden')
  async hide(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(hiddenSchema)) body: z.infer<typeof hiddenSchema>) {
    const { count } = await this.prisma.product.updateMany({ where: { id }, data: { hidden: body.hidden } });
    if (!count) throw notFound('Product');
    await this.activity.log(staff.id, body.hidden ? 'product.hide' : 'product.show', 'Product', id);
    return { id, hidden: body.hidden };
  }

  private own(u: AuthUser) {
    return this.prisma.shop.findUniqueOrThrow({ where: { userId: u.id } });
  }

  private async ownProduct(u: AuthUser, id: string) {
    const p = await this.prisma.product.findFirst({ where: { id, shop: { userId: u.id } } });
    if (!p) throw notFound('Product');
    return p;
  }

  private present({ imageKey, hidden: _h, createdAt: _c, updatedAt: _u, ...p }: Product) {
    return { ...p, imageUrl: this.storage.publicUrl(imageKey) };
  }
}
