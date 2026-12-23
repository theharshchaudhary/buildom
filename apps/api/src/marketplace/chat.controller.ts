import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { messageSchema } from '@buildom/shared';
import { z } from 'zod';
import { CurrentUser, isStaff as staff, may, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { conflict, forbidden, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';

/** A refused or cancelled booking or order keeps its messages, but nobody can add more. */
const OPEN_BOOKING = ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'];
const OPEN_ORDER = ['PLACED', 'ACCEPTED', 'ON_THE_WAY', 'DELIVERED'];
const listQuery = z.object({ after: z.coerce.date().optional() });
const select = { id: true, senderId: true, body: true, readAt: true, createdAt: true, sender: { select: { fullName: true } } } as const;
type MessageBody = z.infer<typeof messageSchema>;

interface Thread {
  /** Which messages belong to it. */
  key: { bookingId: string } | { orderId: string };
  id: string;
  open: boolean;
  people: [string, string];
  isStaff: boolean;
  entityType: 'Chat' | 'OrderChat';
  viewed: { action: string; entityType: string };
  closedMessage: string;
}

/** Messages between the two sides of one booking or one material order. Staff can read them to settle disputes. */
@Controller()
export class ChatController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  @Get('bookings/:id/messages')
  async bookingMessages(@CurrentUser() u: AuthUser, @Param('id') id: string, @Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    return this.list(u, await this.booking(id, u), q.after);
  }

  @Post('bookings/:id/messages')
  async sendToBooking(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(messageSchema)) body: MessageBody) {
    return this.send(u, await this.booking(id, u), body.body);
  }

  @Get('orders/:id/messages')
  async orderMessages(@CurrentUser() u: AuthUser, @Param('id') id: string, @Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    return this.list(u, await this.order(id, u), q.after);
  }

  @Post('orders/:id/messages')
  async sendToOrder(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(messageSchema)) body: MessageBody) {
    return this.send(u, await this.order(id, u), body.body);
  }

  private async list(u: AuthUser, t: Thread, after?: Date) {
    const messages = await this.prisma.message.findMany({
      where: { ...t.key, ...(after ? { createdAt: { gt: after } } : {}) },
      orderBy: { createdAt: 'asc' },
      take: 500,
      select,
    });
    if (t.isStaff) await this.activity.log(u.id, t.viewed.action, t.viewed.entityType, t.id);
    else await this.prisma.message.updateMany({ where: { ...t.key, senderId: { not: u.id }, readAt: null }, data: { readAt: new Date() } });
    return { canSend: !t.isStaff && t.open, messages };
  }

  private async send(u: AuthUser, t: Thread, body: string) {
    if (t.isStaff) throw notFound('Chat');
    if (!t.open) throw conflict('CHAT_CLOSED', t.closedMessage);
    // One notification per unread run, so a burst of messages doesn't flood the other person.
    const alreadyWaiting = await this.prisma.message.count({ where: { ...t.key, senderId: u.id, readAt: null } });
    const message = await this.prisma.message.create({ data: { ...t.key, senderId: u.id, body }, select });
    if (alreadyWaiting === 0) {
      await this.notifications.notify(t.people.find((id) => id !== u.id)!, 'message.new', {
        entityType: t.entityType,
        entityId: t.id,
        params: { name: message.sender.fullName, text: body.slice(0, 80) },
      });
    }
    return message;
  }

  private async booking(id: string, u: AuthUser): Promise<Thread> {
    const b = await this.prisma.booking.findUnique({ where: { id }, select: { status: true, customerId: true, worker: { select: { userId: true } } } });
    if (!b) throw notFound('Booking');
    return this.thread(u, 'Booking', [b.customerId, b.worker.userId], {
      key: { bookingId: id }, id, open: OPEN_BOOKING.includes(b.status), entityType: 'Chat',
      viewed: { action: 'booking.messages_viewed', entityType: 'Booking' }, closedMessage: 'chat.closed',
    });
  }

  private async order(id: string, u: AuthUser): Promise<Thread> {
    const o = await this.prisma.materialOrder.findUnique({ where: { id }, select: { status: true, buyerId: true, shop: { select: { userId: true } } } });
    if (!o) throw notFound('Order');
    return this.thread(u, 'Order', [o.buyerId, o.shop.userId], {
      key: { orderId: id }, id, open: OPEN_ORDER.includes(o.status), entityType: 'OrderChat',
      viewed: { action: 'order.messages_viewed', entityType: 'MaterialOrder' }, closedMessage: 'chat.closedOrder',
    });
  }

  private thread(u: AuthUser, what: string, people: [string, string], t: Omit<Thread, 'people' | 'isStaff'>): Thread {
    const isStaff = staff(u);
    if (isStaff && !may(u, 'messages.read')) throw forbidden('NO_PERMISSION');
    if (!isStaff && !people.includes(u.id)) throw notFound(what);
    return { ...t, people, isStaff };
  }
}
