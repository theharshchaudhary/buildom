import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { complaintSchema, type ComplaintInput } from '@buildom/shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { ActivityService } from '../common/common.module';
import { notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';

/** Customer and worker support: report problems and follow their progress (req. 3.9). */
@Controller('complaints')
export class ComplaintsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body(zod(complaintSchema)) body: ComplaintInput) {
    let againstId: string | null = null;
    if (body.bookingId) {
      const b = await this.prisma.booking.findUnique({
        where: { id: body.bookingId },
        select: { customerId: true, worker: { select: { userId: true } } },
      });
      const isParty = b && (b.customerId === u.id || b.worker.userId === u.id);
      if (!isParty) throw notFound('Booking');
      againstId = b.customerId === u.id ? b.worker.userId : b.customerId;
    }
    const complaint = await this.prisma.complaint.create({
      data: { ...body, authorId: u.id, againstId },
    });
    await this.activity.log(u.id, 'complaint.created', 'Complaint', complaint.id, { type: body.type });
    return complaint;
  }

  @Get('mine')
  mine(@CurrentUser() u: AuthUser) {
    return this.prisma.complaint.findMany({
      where: { authorId: u.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, type: true, subject: true, status: true, resolution: true, bookingId: true, createdAt: true, updatedAt: true },
    });
  }

  @Get(':id')
  async get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const c = await this.prisma.complaint.findFirst({
      where: { id, authorId: u.id },
      select: { id: true, type: true, subject: true, description: true, status: true, resolution: true, bookingId: true, createdAt: true, updatedAt: true },
    });
    if (!c) throw notFound('Complaint');
    return c;
  }
}
