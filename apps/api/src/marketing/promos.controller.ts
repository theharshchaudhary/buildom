import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { promoCheckSchema, promoSchema, type PromoInput } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { PromosService } from './promos.service';

@Controller()
export class PromosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promos: PromosService,
    private readonly activity: ActivityService,
  ) {}

  /** What would come off a price, before booking or ordering. */
  @Roles('CUSTOMER', 'WORKER')
  @Post('promos/check')
  @HttpCode(200)
  async check(@CurrentUser() u: AuthUser, @Body(zod(promoCheckSchema)) body: z.infer<typeof promoCheckSchema>) {
    return { promo: await this.promos.quote(u.id, body.for, body.amount, body.code) };
  }

  @Can('promos')
  @Get('admin/promos')
  async list() {
    const [promos, uses] = await Promise.all([
      this.prisma.promo.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.promoUse.groupBy({ by: ['promoId'], where: { voided: false }, _count: true, _sum: { amount: true } }),
    ]);
    const by = new Map(uses.map((u) => [u.promoId, u]));
    return promos.map((p) => ({ ...p, uses: by.get(p.id)?._count ?? 0, given: by.get(p.id)?._sum.amount ?? 0 }));
  }

  @Can('promos')
  @Post('admin/promos')
  async create(@CurrentUser() staff: AuthUser, @Body(zod(promoSchema)) body: PromoInput) {
    await this.codeFree(body.code);
    const p = await this.prisma.promo.create({ data: body });
    await this.activity.log(staff.id, 'promo.saved', 'Promo', p.id, { code: p.code, kind: p.kind, value: p.value });
    return p;
  }

  @Can('promos')
  @Patch('admin/promos/:id')
  async edit(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(promoSchema)) body: PromoInput) {
    await this.codeFree(body.code, id);
    const { count } = await this.prisma.promo.updateMany({ where: { id }, data: body });
    if (!count) throw notFound('Promo');
    await this.activity.log(staff.id, 'promo.saved', 'Promo', id, { code: body.code, kind: body.kind, value: body.value, active: body.active });
    return { ok: true };
  }

  /** Used codes stay for the record. They can be switched off instead. */
  @Can('promos')
  @Delete('admin/promos/:id')
  async remove(@CurrentUser() staff: AuthUser, @Param('id') id: string) {
    const p = await this.prisma.promo.findUnique({ where: { id }, include: { _count: { select: { uses: true } } } });
    if (!p) throw notFound('Promo');
    if (p._count.uses) throw conflict('PROMO_USED');
    await this.prisma.promo.delete({ where: { id } });
    await this.activity.log(staff.id, 'promo.removed', 'Promo', id, { code: p.code });
    return { ok: true };
  }

  private async codeFree(code: string, exceptId?: string) {
    const other = await this.prisma.promo.findUnique({ where: { code }, select: { id: true } });
    if (other && other.id !== exceptId) throw badRequest('PROMO_EXISTS', 'common.somethingWrong', { code: 'This code already exists.' });
  }
}
