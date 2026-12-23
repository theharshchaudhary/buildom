import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { MIN_SEARCHABLE_LEVEL, WorkersService, cardSelect } from '../workers/workers.service';

const MAX = 200;

/** Workers and shops someone saved to find again. */
@Roles('CUSTOMER', 'WORKER')
@Controller('favourites')
export class FavouritesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workers: WorkersService,
  ) {}

  /** Suspended workers and closed shops drop out of the list, and come back if they do. */
  @Get()
  async list(@CurrentUser() u: AuthUser) {
    const rows = await this.prisma.favourite.findMany({
      where: {
        userId: u.id,
        OR: [
          { worker: { verificationLevel: { gte: MIN_SEARCHABLE_LEVEL }, user: { status: 'ACTIVE' } } },
          { shop: { status: 'APPROVED', user: { status: 'ACTIVE' } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        worker: { select: cardSelect },
        shop: { select: { id: true, name: true, city: true, isOpen: true, ratingAvg: true, ratingCount: true, _count: { select: { products: { where: { hidden: false } } } } } },
      },
    });
    return {
      workers: rows.flatMap((r) => (r.worker ? [this.workers.toCard(r.worker)] : [])),
      shops: rows.flatMap((r) => (r.shop ? [{ ...r.shop, _count: undefined, products: r.shop._count.products }] : [])),
    };
  }

  @Post('workers/:id')
  @HttpCode(200)
  async addWorker(@CurrentUser() u: AuthUser, @Param('id') workerId: string) {
    if (!(await this.prisma.workerProfile.findUnique({ where: { id: workerId }, select: { id: true } }))) throw notFound('Provider');
    return this.add({ userId: u.id, workerId });
  }

  @Post('shops/:id')
  @HttpCode(200)
  async addShop(@CurrentUser() u: AuthUser, @Param('id') shopId: string) {
    if (!(await this.prisma.shop.findUnique({ where: { id: shopId }, select: { id: true } }))) throw notFound('Shop');
    return this.add({ userId: u.id, shopId });
  }

  @Delete('workers/:id')
  removeWorker(@CurrentUser() u: AuthUser, @Param('id') workerId: string) {
    return this.remove({ userId: u.id, workerId });
  }

  @Delete('shops/:id')
  removeShop(@CurrentUser() u: AuthUser, @Param('id') shopId: string) {
    return this.remove({ userId: u.id, shopId });
  }

  private async add(data: { userId: string; workerId?: string; shopId?: string }) {
    if ((await this.prisma.favourite.count({ where: { userId: data.userId } })) >= MAX) throw conflict('TOO_MANY_SAVED');
    await this.prisma.favourite.createMany({ data, skipDuplicates: true });
    return { ok: true };
  }

  private async remove(where: { userId: string; workerId?: string; shopId?: string }) {
    await this.prisma.favourite.deleteMany({ where });
    return { ok: true };
  }
}
