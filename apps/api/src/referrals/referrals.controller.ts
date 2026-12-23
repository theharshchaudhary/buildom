import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { REFERRAL_STATUSES } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { conflict } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { SettingsService } from '../settings/settings.service';
import { ReferralsService } from './referrals.service';

const listQuery = z.object({
  status: z.enum(REFERRAL_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const paySchema = z.object({ reference: z.string().trim().max(120).optional() });
const rejectSchema = z.object({ reason: z.string().trim().min(3).max(300) });
const person = { select: { id: true, fullName: true, phone: true, role: true } } as const;

@Controller()
export class ReferralsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly referrals: ReferralsService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  @Roles('CUSTOMER', 'WORKER', 'SUPPLIER')
  @Get('me/referrals')
  async mine(@CurrentUser() u: AuthUser) {
    const [code, reward, friends] = await Promise.all([
      this.referrals.codeFor(u.id),
      this.settings.get('referralReward'),
      this.prisma.referral.findMany({ where: { referrerId: u.id }, orderBy: { createdAt: 'desc' }, take: 200, include: { friend: { select: { fullName: true } } } }),
    ]);
    return {
      code,
      reward,
      due: friends.reduce((s, r) => s + (r.status === 'EARNED' ? r.reward : 0), 0),
      // First names only: they gave their number to Buildom, not to the inviter.
      friends: friends.map((r) => ({ id: r.id, name: r.friend.fullName.split(' ')[0], status: r.status, reward: r.reward, createdAt: r.createdAt })),
    };
  }

  @Can('money.view')
  @Get('admin/referrals')
  async list(@Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const where = q.status ? { status: q.status } : {};
    const sum = (status: 'EARNED' | 'PAID') => this.prisma.referral.aggregate({ where: { status }, _sum: { reward: true } });
    const [total, items, due, paid, joined] = await Promise.all([
      this.prisma.referral.count({ where }),
      this.prisma.referral.findMany({
        where,
        // Whoever has waited longest gets paid first.
        orderBy: q.status === 'EARNED' ? { earnedAt: 'asc' } : { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { referrer: person, friend: person },
      }),
      sum('EARNED'),
      sum('PAID'),
      this.prisma.referral.count(),
    ]);
    return { total, items, totals: { due: due._sum.reward ?? 0, paid: paid._sum.reward ?? 0, joined } };
  }

  @Can('money.manage')
  @Post('admin/referrals/:id/pay')
  @HttpCode(200)
  async pay(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(paySchema)) body: z.infer<typeof paySchema>) {
    await this.settle(id, 'PAID', ['EARNED'], body.reference);
    const r = await this.prisma.referral.findUniqueOrThrow({ where: { id } });
    await this.activity.log(admin.id, 'referral.paid', 'Referral', id, { amount: r.reward, reference: body.reference });
    await this.notifications.notify(r.referrerId, 'referral.paid', { entityType: 'Referral', entityId: id, params: { amount: r.reward } });
    return { ok: true };
  }

  @Can('money.manage')
  @Post('admin/referrals/:id/reject')
  @HttpCode(200)
  async reject(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(rejectSchema)) body: z.infer<typeof rejectSchema>) {
    await this.settle(id, 'REJECTED', ['JOINED', 'EARNED'], body.reason);
    await this.activity.log(admin.id, 'referral.rejected', 'Referral', id, { reason: body.reason });
    return { ok: true };
  }

  private async settle(id: string, to: 'PAID' | 'REJECTED', from: ('JOINED' | 'EARNED')[], note?: string) {
    const { count } = await this.prisma.referral.updateMany({
      where: { id, status: { in: from }, ...(to === 'PAID' ? { reward: { gt: 0 } } : {}) },
      data: { status: to, settledAt: new Date(), note: note || null },
    });
    if (!count) throw conflict('REFERRAL_CHANGED');
  }
}
