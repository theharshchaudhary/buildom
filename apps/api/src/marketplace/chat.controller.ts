import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { BookingStatus } from '@prisma/client';
import { messageSchema } from '@buildom/shared';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';

/** A finished or refused booking keeps its messages, but nobody can add more. */
const OPEN_FOR_CHAT: BookingStatus[] = ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'];
const listQuery = z.object({ after: z.coerce.date().optional() });

/** Messages between the customer and worker of one booking. Staff can read them to settle disputes. */
@Controller('bookings/:id/messages')
export class ChatController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  @Get()
  async list(@CurrentUser() u: AuthUser, @Param('id') id: string, @Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const b = await this.booking(id, u);
    const messages = await this.prisma.message.findMany({
      where: { bookingId: id, ...(q.after ? { createdAt: { gt: q.after } } : {}) },
      orderBy: { createdAt: 'asc' },
      take: 500,
      select: { id: true, senderId: true, body: true, readAt: true, createdAt: true, sender: { select: { fullName: true } } },
    });
    if (b.isStaff) {
      await this.activity.log(u.id, 'booking.messages_viewed', 'Booking', id);
    } else {
      await this.prisma.message.updateMany({
        where: { bookingId: id, senderId: { not: u.id }, readAt: null },
        data: { readAt: new Date() },
      });
    }
    return { canSend: !b.isStaff && OPEN_FOR_CHAT.includes(b.status), messages };
  }

  @Post()
  async send(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(messageSchema)) body: z.infer<typeof messageSchema>) {
    const b = await this.booking(id, u);
    if (b.isStaff) throw notFound('Booking');
    if (!OPEN_FOR_CHAT.includes(b.status)) throw conflict('CHAT_CLOSED', 'chat.closed');
    // One notification per unread run, so a burst of messages doesn't flood the other person.
    const alreadyWaiting = await this.prisma.message.count({ where: { bookingId: id, senderId: u.id, readAt: null } });
    const message = await this.prisma.message.create({
      data: { bookingId: id, senderId: u.id, body: body.body },
      select: { id: true, senderId: true, body: true, readAt: true, createdAt: true, sender: { select: { fullName: true } } },
    });
    if (alreadyWaiting === 0) {
      await this.notifications.notify(b.customerId === u.id ? b.workerUserId : b.customerId, 'message.new', {
        entityType: 'Chat',
        entityId: id,
        params: { name: message.sender.fullName, text: body.body.slice(0, 80) },
      });
    }
    return message;
  }

  private async booking(id: string, u: AuthUser) {
    const b = await this.prisma.booking.findUnique({
      where: { id },
      select: { status: true, customerId: true, worker: { select: { userId: true } } },
    });
    const isStaff = u.role === 'ADMIN' || u.role === 'OPS';
    if (!b || (!isStaff && b.customerId !== u.id && b.worker.userId !== u.id)) throw notFound('Booking');
    return { status: b.status, customerId: b.customerId, workerUserId: b.worker.userId, isStaff };
  }
}
