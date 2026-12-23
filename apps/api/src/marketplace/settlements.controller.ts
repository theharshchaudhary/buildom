import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Can, CurrentUser, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { conflict } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { HELD, dueToShop, dueToWorker, refundDue } from '../online/refunds';
import { SettingsService } from '../settings/settings.service';

/** The net amount staff saw. Below 0, Buildom pays them. */
const collectSchema = z.object({ amount: z.number().int(), reference: z.string().trim().max(120).optional() });
type Db = PrismaService | Prisma.TransactionClient;
type Side = 'worker' | 'shop';

interface Line {
  id: string;
  amount: number;
}
/** Everything between Buildom and one worker or shop that is not settled yet. */
interface Account {
  commission: Line[];
  /** Paid in the app and due to them. */
  held: Line[];
  /** Discounts Buildom gave their customers. */
  promos: Line[];
}
const sum = (rows: Line[]) => rows.reduce((s, r) => s + r.amount, 0);
const netOf = (a: Account) => sum(a.commission) - sum(a.held) - sum(a.promos);

/**
 * Who owes whom. Workers and shops owe commission; Buildom owes them what customers paid
 * in the app and the discounts it promised. One settlement clears all of it at once.
 */
@Controller()
export class SettlementsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  @Can('money.view')
  @Get('admin/commission')
  async list() {
    const [workers, shops, collected, shopCollected, confirmed, held, refunds] = await Promise.all([
      this.accounts(this.prisma, 'worker'),
      this.accounts(this.prisma, 'shop'),
      this.prisma.booking.aggregate({ where: { commissionPaidAt: { not: null } }, _sum: { commissionAmount: true } }),
      this.prisma.materialOrder.aggregate({ where: { commissionPaidAt: { not: null } }, _sum: { commissionAmount: true } }),
      this.prisma.payment.aggregate({ where: { status: 'CONFIRMED' }, _sum: { amount: true } }),
      this.prisma.onlinePayment.aggregate({ where: HELD, _sum: { amount: true } }),
      this.prisma.onlinePayment.aggregate({ where: refundDue, _sum: { amount: true }, _count: true }),
    ]);
    const [people, places] = await Promise.all([
      this.prisma.workerProfile.findMany({ where: { id: { in: [...workers.keys()] } }, select: { id: true, user: { select: { id: true, fullName: true, phone: true } } } }),
      this.prisma.shop.findMany({ where: { id: { in: [...shops.keys()] } }, select: { id: true, name: true, user: { select: { phone: true } } } }),
    ]);
    const parts = (a: Account) => ({ amount: netOf(a), commission: sum(a.commission), held: sum(a.held), promos: sum(a.promos) });
    const biggest = (a: { amount: number }, b: { amount: number }) => Math.abs(b.amount) - Math.abs(a.amount);
    const rows = people.map((w) => ({ workerId: w.id, user: w.user, bookings: workers.get(w.id)!.commission.length, ...parts(workers.get(w.id)!) })).sort(biggest);
    const shopRows = places.map((s) => ({ shopId: s.id, name: s.name, phone: s.user.phone, orders: shops.get(s.id)!.commission.length, ...parts(shops.get(s.id)!) })).sort(biggest);
    const nets = [...rows, ...shopRows].map((r) => r.amount);
    return {
      totals: {
        due: nets.reduce((s, n) => s + Math.max(n, 0), 0),
        payable: nets.reduce((s, n) => s + Math.max(-n, 0), 0),
        collected: (collected._sum.commissionAmount ?? 0) + (shopCollected._sum.commissionAmount ?? 0),
        paidToWorkers: confirmed._sum.amount ?? 0,
        held: held._sum.amount ?? 0,
        refunds: refunds._sum.amount ?? 0,
        refundCount: refunds._count,
      },
      rows,
      shops: shopRows,
    };
  }

  /** Clears everything between Buildom and a worker. `amount` must match, in case a job finished meanwhile. */
  @Can('money.manage')
  @Post('admin/commission/:workerId/collect')
  collect(@CurrentUser() staff: AuthUser, @Param('workerId') id: string, @Body(zod(collectSchema)) body: z.infer<typeof collectSchema>) {
    return this.settle(staff, 'worker', id, body);
  }

  @Can('money.manage')
  @Post('admin/commission/shops/:shopId/collect')
  collectFromShop(@CurrentUser() staff: AuthUser, @Param('shopId') id: string, @Body(zod(collectSchema)) body: z.infer<typeof collectSchema>) {
    return this.settle(staff, 'shop', id, body);
  }

  private async settle(staff: AuthUser, side: Side, id: string, body: z.infer<typeof collectSchema>) {
    await this.prisma.$transaction(async (tx) => {
      const a = (await this.accounts(tx, side, id)).get(id);
      if (!a || netOf(a) !== body.amount) throw conflict('AMOUNT_CHANGED');
      const now = new Date();
      const ids = (rows: Line[]) => ({ in: rows.map((r) => r.id) });
      const commission = { where: { id: ids(a.commission), commissionPaidAt: null }, data: { commissionPaidAt: now } };
      const [c, h, p] = [
        side === 'worker' ? await tx.booking.updateMany(commission) : await tx.materialOrder.updateMany(commission),
        await tx.onlinePayment.updateMany({ where: { id: ids(a.held), status: 'PAID', paidOutAt: null }, data: { paidOutAt: now } }),
        await tx.promoUse.updateMany({ where: { id: ids(a.promos), voided: false, paidOutAt: null }, data: { paidOutAt: now } }),
      ];
      // Someone else settled or refunded part of it at the same moment.
      if (c.count !== a.commission.length || h.count !== a.held.length || p.count !== a.promos.length) throw conflict('AMOUNT_CHANGED');
      await this.activity.log(
        staff.id, body.amount < 0 ? 'payout.sent' : 'commission.collected', side === 'worker' ? 'WorkerProfile' : 'Shop', id,
        { amount: Math.abs(body.amount), commission: sum(a.commission), inApp: sum(a.held), discounts: sum(a.promos), reference: body.reference }, tx,
      );
    });
    if (body.amount < 0) {
      const owner = side === 'worker'
        ? (await this.prisma.workerProfile.findUniqueOrThrow({ where: { id }, select: { userId: true } })).userId
        : (await this.prisma.shop.findUniqueOrThrow({ where: { id }, select: { userId: true } })).userId;
      await this.notifications.notify(owner, 'payout.sent', { params: { amount: (-body.amount).toLocaleString('en-IN'), reference: body.reference || '-' } });
    }
    return { ok: true };
  }

  private async accounts(db: Db, side: Side, id?: string): Promise<Map<string, Account>> {
    const hold = await this.settings.get('holdOnlineUntilDone');
    const out = new Map<string, Account>();
    const of = (key: string) => out.get(key) ?? (out.set(key, { commission: [], held: [], promos: [] }), out.get(key)!);
    if (side === 'worker') {
      const mine = id ? { workerId: id } : {};
      const [commission, held, promos] = await Promise.all([
        db.booking.findMany({ where: { ...mine, status: 'COMPLETED', commissionAmount: { gt: 0 }, commissionPaidAt: null }, select: { id: true, workerId: true, commissionAmount: true } }),
        db.onlinePayment.findMany({ where: { AND: [dueToWorker(hold), { booking: mine }] }, select: { id: true, amount: true, booking: { select: { workerId: true } } } }),
        db.promoUse.findMany({ where: { voided: false, paidOutAt: null, booking: { ...mine, status: 'COMPLETED' } }, select: { id: true, amount: true, booking: { select: { workerId: true } } } }),
      ]);
      for (const b of commission) of(b.workerId).commission.push({ id: b.id, amount: b.commissionAmount });
      for (const h of held) of(h.booking!.workerId).held.push(h);
      for (const p of promos) of(p.booking!.workerId).promos.push(p);
    } else {
      const mine = id ? { shopId: id } : {};
      const [commission, held, promos] = await Promise.all([
        db.materialOrder.findMany({ where: { ...mine, status: 'DELIVERED', commissionAmount: { gt: 0 }, commissionPaidAt: null }, select: { id: true, shopId: true, commissionAmount: true } }),
        db.onlinePayment.findMany({ where: { AND: [dueToShop(hold), { order: mine }] }, select: { id: true, amount: true, order: { select: { shopId: true } } } }),
        db.promoUse.findMany({ where: { voided: false, paidOutAt: null, order: { ...mine, status: 'DELIVERED' } }, select: { id: true, amount: true, order: { select: { shopId: true } } } }),
      ]);
      for (const o of commission) of(o.shopId).commission.push({ id: o.id, amount: o.commissionAmount });
      for (const h of held) of(h.order!.shopId).held.push(h);
      for (const p of promos) of(p.order!.shopId).promos.push(p);
    }
    return out;
  }
}
