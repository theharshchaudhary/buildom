import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { milestonePlanSchema, type MilestonePlanInput } from '@buildom/shared';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { NotificationsService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { SettingsService } from '../settings/settings.service';
import { lockBooking } from './booking-money';
import { BookingsService } from './bookings.service';

const OPEN = ['CONFIRMED', 'IN_PROGRESS'];
/** The stages the customer saw, so a plan swapped meanwhile is never accepted by accident. */
const answerSchema = z.object({ stages: z.array(z.string()).max(50) });

/** Paying for a big booking stage by stage: the worker suggests the stages, the customer agrees. */
@Controller()
export class PlanController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Sending new stages replaces a suggestion the customer has not answered. */
  @Roles('WORKER')
  @Post('bookings/:id/plan')
  @HttpCode(200)
  async propose(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(milestonePlanSchema)) body: MilestonePlanInput) {
    const least = await this.settings.get('milestoneMinAmount');
    const customerId = await this.prisma.$transaction(async (tx) => {
      const b = await lockBooking(tx, id);
      if (!b || b.worker.userId !== u.id) throw notFound('Booking');
      if (!OPEN.includes(b.status) || b.planStatus === 'ACTIVE' || b.payable === null || b.agreedAmount! < least) throw conflict('PLAN_OFF', 'errors.planOff');
      // Money already recorded stays outside the stages.
      if (body.stages.reduce((s, m) => s + m.amount, 0) !== b.payable - b.recorded) throw badRequest('PLAN_TOTAL', 'errors.planTotal');
      await tx.milestone.deleteMany({ where: { bookingId: id } });
      await tx.milestone.createMany({ data: body.stages.map((m, sortOrder) => ({ ...m, bookingId: id, sortOrder })) });
      await tx.booking.update({ where: { id }, data: { planStatus: 'PROPOSED' } });
      return b.customerId;
    });
    await this.notifications.notify(customerId, 'booking.plan_proposed', { entityType: 'Booking', entityId: id });
    return this.bookings.get(id, u);
  }

  @Roles('CUSTOMER')
  @Post('bookings/:id/plan/accept')
  @HttpCode(200)
  accept(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(answerSchema)) body: z.infer<typeof answerSchema>) {
    return this.answer(u, id, body.stages, true);
  }

  @Roles('CUSTOMER')
  @Post('bookings/:id/plan/decline')
  @HttpCode(200)
  decline(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(answerSchema)) body: z.infer<typeof answerSchema>) {
    return this.answer(u, id, body.stages, false);
  }

  private async answer(u: AuthUser, id: string, seen: string[], yes: boolean) {
    const workerUserId = await this.prisma.$transaction(async (tx) => {
      const b = await lockBooking(tx, id);
      if (!b || b.customerId !== u.id) throw notFound('Booking');
      if (b.planStatus !== 'PROPOSED' || !OPEN.includes(b.status) || b.milestones.map((m) => m.id).join() !== seen.join()) throw conflict('PLAN_CHANGED', 'errors.planChanged');
      if (!yes) await tx.milestone.deleteMany({ where: { bookingId: id } });
      await tx.booking.update({ where: { id }, data: { planStatus: yes ? 'ACTIVE' : 'NONE' } });
      return b.worker.userId;
    });
    await this.notifications.notify(workerUserId, yes ? 'booking.plan_accepted' : 'booking.plan_declined', { entityType: 'Booking', entityId: id });
    return this.bookings.get(id, u);
  }

  /** The worker says a stage is finished, so the customer can check it and pay. */
  @Roles('WORKER')
  @Post('milestones/:id/done')
  @HttpCode(200)
  async done(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const m = await this.prisma.milestone.findFirst({ where: { id, booking: { worker: { userId: u.id } } }, include: { booking: true, payments: { where: { status: { not: 'REJECTED' } } } } });
    if (!m) throw notFound('Stage');
    const { count } = await this.prisma.milestone.updateMany({
      where: { id, doneAt: null, booking: { planStatus: 'ACTIVE', status: { in: ['CONFIRMED', 'IN_PROGRESS'] } } },
      data: { doneAt: new Date() },
    });
    if (!count) throw conflict('PLAN_CHANGED', 'errors.planChanged');
    const left = m.amount - m.payments.reduce((s, p) => s + p.amount, 0);
    await this.notifications.notify(m.booking.customerId, left > 0 ? 'booking.stage_done' : 'booking.stage_done_paid', {
      entityType: 'Booking', entityId: m.bookingId, params: { stage: m.title, ...(left > 0 ? { amount: left.toLocaleString('en-IN') } : {}) },
    });
    return this.bookings.get(m.bookingId, u);
  }
}
