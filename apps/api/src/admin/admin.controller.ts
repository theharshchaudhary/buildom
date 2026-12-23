import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import type { Prisma } from '@prisma/client';
import { BookingAction, bookingActionSchema, ComplaintStatus } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Roles, may, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { badRequest, forbidden, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { BookingsService, recomputeRating } from '../marketplace/bookings.service';
import { MAX_UPLOAD_BYTES, StorageService } from '../common/common.module';
import { refundDue } from '../online/refunds';
import { SettingsService } from '../settings/settings.service';

const page = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
};
const usersQuery = z.object({
  ...page,
  role: z.enum(['CUSTOMER', 'WORKER', 'SUPPLIER', 'ADMIN', 'OPS']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'RESTRICTED']).optional(),
  q: z.string().trim().max(100).optional(),
});
const statusBody = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'RESTRICTED']),
  reason: z.string().trim().min(3).max(500),
});
const verificationQuery = z.object({
  ...page,
  status: z.enum(['PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'NOT_SUBMITTED']).default('PENDING'),
});
const docReviewBody = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED']),
  note: z.string().trim().max(500).optional(),
});
const verificationDecision = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'NEEDS_INFO']),
    level: z.number().int().min(1).max(4).optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((d) => d.decision !== 'APPROVE' || (d.level ?? 0) >= 2, { message: 'level', path: ['level'] })
  .refine((d) => d.decision === 'APPROVE' || d.note, { message: 'errors.required', path: ['note'] });
const categoryBody = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).min(2).max(40),
  nameEn: z.string().trim().min(2).max(60),
  nameNe: z.string().trim().min(1).max(60),
  icon: z.string().trim().min(1).max(40),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});
const bookingsQuery = z.object({
  ...page,
  status: z.enum(['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'EXPIRED', 'CANCELLED', 'DISPUTED']).optional(),
  q: z.string().trim().max(100).optional(),
  /** Bookings where this person is the customer or the worker. */
  userId: z.string().optional(),
});
const adminActionSchema = z.enum([BookingAction.CANCEL, BookingAction.RESOLVE_COMPLETED, BookingAction.RESOLVE_CANCELLED]);
// ACTIVE = everything still needing staff: open, investigating or escalated.
const complaintsQuery = z.object({ ...page, status: z.union([z.nativeEnum(ComplaintStatus), z.literal('ACTIVE')]).optional() });
const complaintUpdate = z.object({
  status: z.nativeEnum(ComplaintStatus),
  resolution: z.string().trim().max(2000).optional(),
  assignedToId: z.string().optional().nullable(),
});

/** Only administrators act on other staff, or a role with people.manage could take over an administrator. */
export async function assertMayManage(prisma: PrismaService, staff: AuthUser, targetId: string) {
  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { role: true } });
  if (!target) throw notFound('User');
  if (staff.role !== 'ADMIN' && (target.role === 'ADMIN' || target.role === 'OPS')) throw forbidden('NO_PERMISSION');
}

const paged = (p: { page: number; pageSize: number }) => ({ skip: (p.page - 1) * p.pageSize, take: p.pageSize });

/** Admin dashboard API. Staff get in; @Can says what their role needs for each part. */
@Roles('ADMIN', 'OPS')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly bookings: BookingsService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
  ) {}

  // ---------- overview (req. 8.1) ----------

  @Get('stats')
  async stats(@CurrentUser() staff: AuthUser) {
    const money = may(staff, 'money.view', 'reports');
    const c = this.prisma;
    const [customers, workers, verifiedWorkers, pendingVerification, bookingsByStatus, openComplaints, completedValue, activeCategories, pendingShops, referralsToPay, refundsDue] =
      await Promise.all([
        c.user.count({ where: { role: 'CUSTOMER' } }),
        c.user.count({ where: { role: 'WORKER' } }),
        c.workerProfile.count({ where: { verificationLevel: { gte: 2 } } }),
        c.workerProfile.count({ where: { verificationStatus: 'PENDING' } }),
        c.booking.groupBy({ by: ['status'], _count: true }),
        c.complaint.count({ where: { status: { in: ['OPEN', 'INVESTIGATING', 'ESCALATED'] } } }),
        c.booking.aggregate({ where: { status: 'COMPLETED' }, _sum: { agreedAmount: true }, _avg: { agreedAmount: true } }),
        c.serviceCategory.count({ where: { active: true } }),
        c.shop.count({ where: { status: 'PENDING' } }),
        c.referral.count({ where: { status: 'EARNED', reward: { gt: 0 } } }),
        c.onlinePayment.count({ where: refundDue }),
      ]);
    const byStatus = Object.fromEntries(bookingsByStatus.map((b) => [b.status, b._count]));
    return {
      customers,
      workers,
      verifiedWorkers,
      pendingVerification,
      bookings: byStatus,
      activeBookings: (byStatus.REQUESTED ?? 0) + (byStatus.CONFIRMED ?? 0) + (byStatus.IN_PROGRESS ?? 0),
      openComplaints,
      completedBookingValue: money ? (completedValue._sum.agreedAmount ?? 0) : null,
      averageBookingValue: money ? Math.round(completedValue._avg.agreedAmount ?? 0) : null,
      activeCategories,
      pendingShops,
      referralsToPay,
      refundsDue,
    };
  }

  /** Bookings per day for two weeks, and this week's growth against the week before. Days are Nepal time. */
  @Get('trends')
  async trends(@CurrentUser() staff: AuthUser) {
    const DAY = 86_400_000;
    const NEPAL_OFFSET = (5 * 60 + 45) * 60_000;
    const dayOf = (d: Date) => new Date(d.getTime() + NEPAL_OFFSET).toISOString().slice(0, 10);
    const now = Date.now();
    // Midnight in Nepal, 13 days ago: 14 calendar days including today.
    const start = new Date(Math.floor((now + NEPAL_OFFSET) / DAY) * DAY - 13 * DAY - NEPAL_OFFSET);
    const weekAgo = new Date(start.getTime() + 7 * DAY);

    const [bookings, customers, completed] = await Promise.all([
      this.prisma.booking.findMany({ where: { createdAt: { gte: start } }, select: { createdAt: true } }),
      this.prisma.user.findMany({ where: { role: 'CUSTOMER', createdAt: { gte: start } }, select: { createdAt: true } }),
      this.prisma.booking.findMany({ where: { status: 'COMPLETED', completedAt: { gte: start } }, select: { completedAt: true, agreedAmount: true } }),
    ]);
    const perDay = new Map<string, number>();
    for (const b of bookings) perDay.set(dayOf(b.createdAt), (perDay.get(dayOf(b.createdAt)) ?? 0) + 1);
    const split = <T>(rows: T[], at: (r: T) => Date, amount: (r: T) => number = () => 1) => ({
      now: rows.filter((r) => at(r) >= weekAgo).reduce((s, r) => s + amount(r), 0),
      before: rows.filter((r) => at(r) < weekAgo).reduce((s, r) => s + amount(r), 0),
    });
    return {
      days: Array.from({ length: 14 }, (_, i) => {
        const date = dayOf(new Date(start.getTime() + i * DAY));
        return { date, bookings: perDay.get(date) ?? 0 };
      }),
      week: {
        bookings: split(bookings, (b) => b.createdAt),
        customers: split(customers, (u) => u.createdAt),
        completedValue: may(staff, 'money.view', 'reports') ? split(completed, (b) => b.completedAt!, (b) => b.agreedAmount ?? 0) : null,
      },
    };
  }

  // ---------- users (req. 8.2) ----------

  @Can('people.view')
  @Get('users')
  async users(@Query(zod(usersQuery)) q: z.infer<typeof usersQuery>) {
    const where: Prisma.UserWhereInput = {
      ...(q.role ? { role: q.role } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.q
        ? { OR: [{ fullName: { contains: q.q, mode: 'insensitive' } }, { phone: { contains: q.q } }] }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...paged(q),
        select: {
          id: true, phone: true, fullName: true, role: true, status: true, createdAt: true,
          workerProfile: { select: { id: true, verificationLevel: true, verificationStatus: true, ratingAvg: true, jobsCompleted: true } },
        },
      }),
    ]);
    return { total, items };
  }

  @Can('people.view', 'verify')
  @Get('users/:id')
  async user(@CurrentUser() staff: AuthUser, @Param('id') id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true, phone: true, email: true, emailVerifiedAt: true, fullName: true, role: true, status: true, locale: true, createdAt: true,
        addresses: true,
        shop: { select: { id: true, name: true, status: true } },
        workerProfile: {
          include: {
            skills: { include: { category: { select: { nameEn: true } } } },
            documents: { orderBy: { createdAt: 'desc' }, select: { id: true, type: true, mimeType: true, status: true, reviewNote: true, createdAt: true, reviewedAt: true } },
            portfolio: true,
          },
        },
        _count: { select: { customerBookings: true, complaints: true, complaintsAgainst: true } },
      },
    });
    if (!user) throw notFound('User');
    const history = await this.prisma.activityLog.findMany({
      where: { OR: [{ entityId: id }, { entityId: user.workerProfile?.id ?? user.shop?.id ?? '-' }, { actorId: id }] },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { actor: { select: { fullName: true, role: true } } },
    });
    // Identity documents are only for those who check them.
    const workerProfile = user.workerProfile && !may(staff, 'verify') ? { ...user.workerProfile, documents: [] } : user.workerProfile;
    return { ...user, workerProfile, history: may(staff, 'audit', 'people.view') ? history : [] };
  }

  @Can('people.manage')
  @Post('users/:id/status')
  async setStatus(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(statusBody)) body: z.infer<typeof statusBody>) {
    if (id === admin.id) throw badRequest('CANNOT_CHANGE_OWN_STATUS');
    await assertMayManage(this.prisma, admin, id);
    const user = await this.prisma.user.update({ where: { id }, data: { status: body.status } });
    if (body.status === 'SUSPENDED') {
      await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await this.activity.log(admin.id, `user.status.${body.status.toLowerCase()}`, 'User', id, { reason: body.reason });
    return { id: user.id, status: user.status };
  }

  // ---------- verification (req. 8.3) ----------

  @Can('verify')
  @Get('verifications')
  async verificationQueue(@Query(zod(verificationQuery)) q: z.infer<typeof verificationQuery>) {
    const where = { verificationStatus: q.status };
    const [total, items] = await Promise.all([
      this.prisma.workerProfile.count({ where }),
      this.prisma.workerProfile.findMany({
        where,
        orderBy: { updatedAt: 'asc' }, // oldest submissions first
        ...paged(q),
        include: {
          user: { select: { id: true, fullName: true, phone: true, createdAt: true } },
          skills: { include: { category: { select: { nameEn: true } } } },
          documents: { select: { id: true, type: true, status: true, createdAt: true } },
        },
      }),
    ]);
    return { total, items };
  }

  /** Streams a private identity document. Every view is written to the audit log. */
  @Can('verify')
  @Get('documents/:id/file')
  async documentFile(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const doc = await this.prisma.verificationDocument.findUnique({ where: { id } });
    if (!doc) throw notFound('Document');
    await this.activity.log(staff.id, 'verification.document_viewed', 'VerificationDocument', id);
    const buf = await this.storage.read(doc.fileKey);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline');
    res.send(buf);
  }

  @Can('verify')
  @Post('documents/:id/review')
  async reviewDocument(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(docReviewBody)) body: z.infer<typeof docReviewBody>) {
    const doc = await this.prisma.verificationDocument.update({
      where: { id },
      data: { status: body.status, reviewNote: body.note, reviewedById: staff.id, reviewedAt: new Date() },
    });
    await this.activity.log(staff.id, `verification.document_${body.status.toLowerCase()}`, 'VerificationDocument', id, { note: body.note });
    return doc;
  }

  /** Approve (with a level), reject, or ask for more information. Levels: 2 ID, 3 skill, 4 Buildom Trusted. */
  @Can('verify')
  @Post('workers/:id/verification')
  async decide(@CurrentUser() staff: AuthUser, @Param('id') workerId: string, @Body(zod(verificationDecision)) body: z.infer<typeof verificationDecision>) {
    const w = await this.prisma.workerProfile.findUnique({ where: { id: workerId } });
    if (!w) throw notFound('Worker');
    if (body.level === 4) {
      // Buildom Trusted (req. 5.2): verified skills, completed jobs, good ratings, no open complaints.
      const openComplaints = await this.prisma.complaint.count({
        where: { againstId: w.userId, status: { in: ['OPEN', 'INVESTIGATING', 'ESCALATED'] } },
      });
      const { trustedMinJobs, trustedMinRating } = await this.settings.all();
      if (w.verificationLevel < 3 || w.jobsCompleted < trustedMinJobs || w.ratingAvg < trustedMinRating || openComplaints > 0) {
        throw badRequest('NOT_ELIGIBLE_FOR_TRUSTED');
      }
    }
    const data: Prisma.WorkerProfileUpdateInput =
      body.decision === 'APPROVE'
        ? { verificationStatus: 'APPROVED', verificationLevel: body.level, verifiedAt: new Date() }
        : body.decision === 'REJECT'
          ? { verificationStatus: 'REJECTED', verificationLevel: 1 }
          : { verificationStatus: 'NEEDS_INFO' };
    const updated = await this.prisma.workerProfile.update({ where: { id: workerId }, data });
    if (body.decision === 'APPROVE') {
      // Approval covers the documents staff just reviewed; anything still pending is accepted with it.
      await this.prisma.verificationDocument.updateMany({
        where: { workerId, status: 'PENDING' },
        data: { status: 'ACCEPTED', reviewedById: staff.id, reviewedAt: new Date() },
      });
    }
    await this.activity.log(staff.id, `verification.${body.decision.toLowerCase()}`, 'WorkerProfile', workerId, {
      level: body.level,
      previousLevel: w.verificationLevel,
      note: body.note,
    });
    await this.notifications.notify(w.userId, `verification.${body.decision.toLowerCase()}`, {
      entityType: 'WorkerProfile',
      entityId: workerId,
      params: { level: updated.verificationLevel, note: body.note ?? '' },
    });
    return { id: updated.id, verificationStatus: updated.verificationStatus, verificationLevel: updated.verificationLevel };
  }

  // ---------- categories (req. 8.6) ----------

  @Get('categories')
  async categories() {
    const rows = await this.prisma.serviceCategory.findMany({ orderBy: { sortOrder: 'asc' } });
    return rows.map(({ imageKey, ...c }) => ({ ...c, imageUrl: this.storage.publicUrl(imageKey) }));
  }

  @Can('lists')
  @Post('categories')
  async createCategory(@CurrentUser() admin: AuthUser, @Body(zod(categoryBody)) body: z.infer<typeof categoryBody>) {
    const c = await this.prisma.serviceCategory.create({ data: body });
    await this.activity.log(admin.id, 'category.create', 'ServiceCategory', c.id, body);
    return c;
  }

  @Can('lists')
  @Patch('categories/:id')
  async updateCategory(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(categoryBody.partial())) body: Partial<z.infer<typeof categoryBody>>) {
    const c = await this.prisma.serviceCategory.update({ where: { id }, data: body });
    await this.activity.log(admin.id, 'category.update', 'ServiceCategory', id, body);
    return c;
  }

  @Can('lists')
  @Post('categories/:id/image')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async categoryImage(@CurrentUser() admin: AuthUser, @Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    if (!(await this.prisma.serviceCategory.findUnique({ where: { id }, select: { id: true } }))) throw notFound('Category');
    const { key } = await this.storage.save(file, 'public', 'categories');
    await this.prisma.serviceCategory.update({ where: { id }, data: { imageKey: key } });
    await this.activity.log(admin.id, 'category.update', 'ServiceCategory', id, { image: true });
    return { ok: true };
  }

  @Can('lists')
  @Delete('categories/:id/image')
  async removeCategoryImage(@CurrentUser() admin: AuthUser, @Param('id') id: string) {
    await this.prisma.serviceCategory.updateMany({ where: { id }, data: { imageKey: null } });
    await this.activity.log(admin.id, 'category.update', 'ServiceCategory', id, { image: false });
    return { ok: true };
  }

  // ---------- bookings (req. 8.4) ----------

  @Can('work.view')
  @Get('bookings')
  async listBookings(@Query(zod(bookingsQuery)) q: z.infer<typeof bookingsQuery>) {
    const text = { contains: q.q, mode: 'insensitive' as const };
    const where: Prisma.BookingWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      AND: [
        q.userId ? { OR: [{ customerId: q.userId }, { worker: { userId: q.userId } }] } : {},
        q.q ? { OR: [{ job: { title: text } }, { customer: { fullName: text } }, { worker: { user: { fullName: text } } }] } : {},
      ],
    };
    const [total, items] = await Promise.all([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        ...paged(q),
        include: {
          job: { select: { title: true, category: { select: { nameEn: true } } } },
          customer: { select: { id: true, fullName: true, phone: true } },
          worker: { select: { id: true, user: { select: { fullName: true, phone: true } } } },
        },
      }),
    ]);
    return { total, items };
  }

  @Can('work.view')
  @Get('bookings/:id')
  booking(@CurrentUser() staff: AuthUser, @Param('id') id: string) {
    return this.bookings.get(id, staff);
  }

  @Can('work.act')
  @Post('bookings/:id/actions/:action')
  bookingAction(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @Param('action', zod(adminActionSchema)) action: z.infer<typeof adminActionSchema>,
    @Body(zod(bookingActionSchema)) body: z.infer<typeof bookingActionSchema>,
  ) {
    return this.bookings.act(id, action, admin, body.reason);
  }

  // ---------- complaints & disputes (req. 8.5) ----------

  @Can('complaints')
  @Get('complaints')
  async complaints(@Query(zod(complaintsQuery)) q: z.infer<typeof complaintsQuery>) {
    const where: Prisma.ComplaintWhereInput =
      q.status === 'ACTIVE'
        ? { status: { in: ['OPEN', 'INVESTIGATING', 'ESCALATED'] } }
        : q.status
          ? { status: q.status }
          : {};
    const [total, items] = await Promise.all([
      this.prisma.complaint.count({ where }),
      this.prisma.complaint.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...paged(q),
        include: {
          author: { select: { id: true, fullName: true, role: true } },
          against: { select: { id: true, fullName: true, role: true } },
        },
      }),
    ]);
    return { total, items };
  }

  @Can('complaints')
  @Patch('complaints/:id')
  async updateComplaint(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(complaintUpdate)) body: z.infer<typeof complaintUpdate>) {
    const c = await this.prisma.complaint.update({ where: { id }, data: body });
    await this.activity.log(staff.id, `complaint.${body.status.toLowerCase()}`, 'Complaint', id, { resolution: body.resolution });
    await this.notifications.notify(c.authorId, 'complaint.updated', { entityType: 'Complaint', entityId: id, params: { status: c.status } });
    return c;
  }

  // ---------- fraud: hide fake reviews (req. 8.7) ----------

  @Can('reviews')
  @Post('reviews/:id/hide')
  async hideReview(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(z.object({ reason: z.string().trim().min(3) }))) body: { reason: string }) {
    const review = await this.prisma.$transaction(async (tx) => {
      const r = await tx.review.update({ where: { id }, data: { hidden: true } });
      await recomputeRating(tx, r.workerId);
      return r;
    });
    await this.activity.log(admin.id, 'review.hide', 'Review', id, { reason: body.reason });
    return { id: review.id, hidden: true };
  }

  @Can('audit')
  @Get('activity')
  activityLog(@Query(zod(z.object(page))) q: { page: number; pageSize: number }) {
    return this.prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      ...paged(q),
      include: { actor: { select: { fullName: true, role: true } } },
    });
  }
}
