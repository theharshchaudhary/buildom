import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PERMISSION_KEYS, phoneSchema, type Permission } from '@buildom/shared';
import * as bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { Can, CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, StorageService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { recomputeRating } from '../marketplace/bookings.service';
import { assertMayManage } from './admin.controller';

const page = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
};
const paged = (p: { page: number; pageSize: number }) => ({ skip: (p.page - 1) * p.pageSize, take: p.pageSize });
/** 'ADMIN', or the id of a staff role. */
const accessBody = z.object({ access: z.string().min(1).max(40) });
const newStaff = accessBody.extend({ phone: phoneSchema, fullName: z.string().trim().min(2).max(100) });
const roleBody = z.object({
  name: z.string().trim().min(2).max(40),
  permissions: z.array(z.enum(PERMISSION_KEYS as [Permission, ...Permission[]])).transform((p) => [...new Set(p)]),
});
const jobsQuery = z.object({
  ...page,
  status: z.enum(['OPEN', 'BOOKED', 'CLOSED', 'CANCELLED']).optional(),
  q: z.string().trim().max(100).optional(),
});
const reviewsQuery = z.object({ ...page, show: z.enum(['visible', 'hidden', 'low']).default('visible') });
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const reportQuery = z.object({ from: isoDay, to: isoDay });

const DAY_MS = 86_400_000;
/** Midnight in Nepal at the start of a calendar day. */
const nepalMidnight = (day: string) => new Date(`${day}T00:00:00+05:45`);

/** Readable one-time password: no look-alike characters, always a letter and a digit. */
function temporaryPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (;;) {
    const p = Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join('');
    if (/[a-z]/.test(p) && /\d/.test(p)) return p;
  }
}

/** Staff accounts, posted jobs, reviews and reports for the admin panel. */
@Roles('ADMIN', 'OPS')
@Controller('admin')
export class ManagementController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly auth: AuthService,
    private readonly storage: StorageService,
  ) {}

  // ---------- staff ----------

  @Get('staff')
  async staff() {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'OPS'] } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, fullName: true, phone: true, email: true, role: true, status: true, avatarKey: true, createdAt: true, staffRole: { select: { id: true, name: true } },
        refreshTokens: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
      },
    });
    return rows.map(({ avatarKey, refreshTokens, ...u }) => ({
      ...u,
      avatarUrl: this.storage.publicUrl(avatarKey),
      lastSeenAt: refreshTokens[0]?.createdAt ?? null,
    }));
  }

  /** Creates a staff account. The temporary password is returned once and never stored in the clear. */
  @Roles('ADMIN')
  @Post('staff')
  async addStaff(@CurrentUser() admin: AuthUser, @Body(zod(newStaff)) { access, ...body }: z.infer<typeof newStaff>) {
    if (await this.prisma.user.findUnique({ where: { phone: body.phone }, select: { id: true } })) {
      throw conflict('PHONE_TAKEN', 'errors.phoneTaken');
    }
    const { data, name } = await this.access(access);
    const password = temporaryPassword();
    const user = await this.prisma.user.create({
      data: { ...body, ...data, phoneVerifiedAt: new Date(), passwordHash: await bcrypt.hash(password, 12) },
    });
    await this.activity.log(admin.id, 'staff.added', 'User', user.id, { role: name });
    return { id: user.id, temporaryPassword: password };
  }

  @Roles('ADMIN')
  @Patch('staff/:id')
  async setAccess(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(accessBody)) body: z.infer<typeof accessBody>) {
    // Administrators can't demote themselves, so there is always at least one left.
    if (id === admin.id) throw badRequest('CANNOT_CHANGE_OWN_STATUS');
    const { data, name } = await this.access(body.access);
    const { count } = await this.prisma.user.updateMany({ where: { id, role: { in: ['ADMIN', 'OPS'] } }, data });
    if (!count) throw notFound('Staff member');
    await this.activity.log(admin.id, 'staff.role_changed', 'User', id, { role: name });
    return { id, role: data.role };
  }

  private async access(access: string) {
    if (access === 'ADMIN') return { data: { role: 'ADMIN' as const, staffRoleId: null }, name: 'Administrator' };
    const role = await this.prisma.staffRole.findUnique({ where: { id: access } });
    if (!role) throw badRequest('UNKNOWN_ROLE', 'common.somethingWrong', { access: 'Choose a role.' });
    return { data: { role: 'OPS' as const, staffRoleId: role.id }, name: role.name };
  }

  // ---------- staff roles ----------

  @Get('roles')
  async roles() {
    const rows = await this.prisma.staffRole.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { users: true } } } });
    return rows.map(({ _count, ...r }) => ({ ...r, members: _count.users }));
  }

  @Roles('ADMIN')
  @Post('roles')
  async addRole(@CurrentUser() admin: AuthUser, @Body(zod(roleBody)) body: z.infer<typeof roleBody>) {
    await this.nameFree(body.name);
    const role = await this.prisma.staffRole.create({ data: body });
    await this.activity.log(admin.id, 'role.saved', 'StaffRole', role.id, { name: body.name, permissions: body.permissions });
    return role;
  }

  @Roles('ADMIN')
  @Put('roles/:id')
  async saveRole(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body(zod(roleBody)) body: z.infer<typeof roleBody>) {
    await this.nameFree(body.name, id);
    const { count } = await this.prisma.staffRole.updateMany({ where: { id }, data: body });
    if (!count) throw notFound('Role');
    await this.activity.log(admin.id, 'role.saved', 'StaffRole', id, { name: body.name, permissions: body.permissions });
    return { ok: true };
  }

  @Roles('ADMIN')
  @Delete('roles/:id')
  async removeRole(@CurrentUser() admin: AuthUser, @Param('id') id: string) {
    const role = await this.prisma.staffRole.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
    if (!role) throw notFound('Role');
    // Otherwise its members would silently lose all access.
    if (role._count.users) throw conflict('ROLE_IN_USE');
    await this.prisma.staffRole.delete({ where: { id } });
    await this.activity.log(admin.id, 'role.removed', 'StaffRole', id, { name: role.name });
    return { ok: true };
  }

  private async nameFree(name: string, exceptId?: string) {
    const other = await this.prisma.staffRole.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
    if (other) throw badRequest('ROLE_EXISTS', 'common.somethingWrong', { name: 'Another role already has this name.' });
  }

  /** For people who forgot theirs. Signs them out everywhere. */
  @Can('people.manage')
  @Post('users/:id/temporary-password')
  async issuePassword(@CurrentUser() admin: AuthUser, @Param('id') id: string) {
    if (id === admin.id) throw badRequest('CANNOT_CHANGE_OWN_STATUS');
    await assertMayManage(this.prisma, admin, id);
    const password = temporaryPassword();
    await this.auth.setPassword(id, password);
    await this.activity.log(admin.id, 'user.temporary_password', 'User', id);
    return { temporaryPassword: password };
  }

  // ---------- jobs ----------

  @Can('work.view')
  @Get('jobs')
  async jobs(@Query(zod(jobsQuery)) q: z.infer<typeof jobsQuery>) {
    const where: Prisma.JobWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q
        ? { OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { customer: { fullName: { contains: q.q, mode: 'insensitive' } } }] }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.job.count({ where }),
      this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...paged(q),
        select: {
          id: true, title: true, status: true, addressText: true, budgetMin: true, budgetMax: true, createdAt: true, targetWorkerId: true,
          category: { select: { nameEn: true } },
          customer: { select: { id: true, fullName: true } },
          _count: { select: { quotes: true } },
        },
      }),
    ]);
    return { total, items };
  }

  @Can('work.view')
  @Get('jobs/:id')
  async job(@Param('id') id: string) {
    const job = await this.prisma.job.findUnique({
      where: { id },
      include: {
        category: { select: { nameEn: true, nameNe: true } },
        customer: { select: { id: true, fullName: true, phone: true } },
        quotes: {
          orderBy: { amount: 'asc' },
          include: { worker: { select: { verificationLevel: true, ratingAvg: true, ratingCount: true, user: { select: { id: true, fullName: true } } } } },
        },
        bookings: { orderBy: { createdAt: 'desc' }, select: { id: true, status: true, createdAt: true, worker: { select: { user: { select: { fullName: true } } } } } },
      },
    });
    if (!job) throw notFound('Job');
    const { attachmentKeys, ...rest } = job;
    return { ...rest, attachmentUrls: attachmentKeys.map((k) => this.storage.publicUrl(k)) };
  }

  // ---------- reviews ----------

  @Can('work.view', 'reviews')
  @Get('reviews')
  async reviews(@Query(zod(reviewsQuery)) q: z.infer<typeof reviewsQuery>) {
    const where: Prisma.ReviewWhereInput = q.show === 'low' ? { hidden: false, overall: { lt: 3 } } : { hidden: q.show === 'hidden' };
    const [total, items] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...paged(q),
        select: {
          id: true, overall: true, comment: true, hidden: true, createdAt: true,
          author: { select: { id: true, fullName: true } },
          booking: { select: { id: true, job: { select: { title: true } }, worker: { select: { user: { select: { id: true, fullName: true } } } } } },
        },
      }),
    ]);
    return { total, items };
  }

  @Can('reviews')
  @Post('reviews/:id/show')
  async showReview(@CurrentUser() admin: AuthUser, @Param('id') id: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.review.update({ where: { id }, data: { hidden: false } });
      await recomputeRating(tx, r.workerId);
    });
    await this.activity.log(admin.id, 'review.show', 'Review', id);
    return { id, hidden: false };
  }

  // ---------- reports ----------

  /** Bookings requested between two Nepal dates, inclusive. */
  @Can('reports')
  @Get('reports/bookings')
  async report(@Query(zod(reportQuery)) q: z.infer<typeof reportQuery>) {
    const from = nepalMidnight(q.from);
    const until = new Date(nepalMidnight(q.to).getTime() + DAY_MS);
    if (Number.isNaN(from.getTime()) || Number.isNaN(until.getTime()) || from >= until) throw badRequest('BAD_DATE_RANGE');
    if (until.getTime() - from.getTime() > 366 * DAY_MS) throw badRequest('RANGE_TOO_LONG');
    const range = { gte: from, lt: until };
    const [bookings, customers, workers] = await Promise.all([
      this.prisma.booking.findMany({
        where: { createdAt: range },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, status: true, agreedAmount: true, pricingModel: true, isEmergency: true, createdAt: true, completedAt: true,
          job: { select: { title: true, category: { select: { nameEn: true } } } },
          customer: { select: { fullName: true } },
          worker: { select: { user: { select: { fullName: true } } } },
        },
      }),
      this.prisma.user.count({ where: { role: 'CUSTOMER', createdAt: range } }),
      this.prisma.user.count({ where: { role: 'WORKER', createdAt: range } }),
    ]);
    const group = (key: (b: (typeof bookings)[number]) => string) => {
      const m = new Map<string, { name: string; bookings: number; completed: number; value: number }>();
      for (const b of bookings) {
        const g = m.get(key(b)) ?? { name: key(b), bookings: 0, completed: 0, value: 0 };
        g.bookings += 1;
        if (b.status === 'COMPLETED') {
          g.completed += 1;
          g.value += b.agreedAmount ?? 0;
        }
        m.set(key(b), g);
      }
      return [...m.values()].sort((x, y) => y.value - x.value || y.bookings - x.bookings);
    };
    const completed = bookings.filter((b) => b.status === 'COMPLETED');
    return {
      totals: {
        bookings: bookings.length,
        completed: completed.length,
        fellThrough: bookings.filter((b) => ['REJECTED', 'EXPIRED', 'CANCELLED'].includes(b.status)).length,
        value: completed.reduce((s, b) => s + (b.agreedAmount ?? 0), 0),
        newCustomers: customers,
        newWorkers: workers,
      },
      services: group((b) => b.job.category.nameEn),
      workers: group((b) => b.worker.user.fullName).slice(0, 10),
      rows: bookings.map((b) => ({
        id: b.id,
        requestedAt: b.createdAt,
        completedAt: b.completedAt,
        status: b.status,
        job: b.job.title,
        service: b.job.category.nameEn,
        customer: b.customer.fullName,
        worker: b.worker.user.fullName,
        amount: b.agreedAmount,
        charged: b.pricingModel,
        emergency: b.isEmergency,
      })),
    };
  }
}
