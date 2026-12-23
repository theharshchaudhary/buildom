import { Body, Controller, Get, Logger, Post, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AUDIENCES, announcementSchema, type AnnouncementInput } from '@buildom/shared';
import { z } from 'zod';
import { ChannelsService } from '../channels/channels.service';
import { Can, CurrentUser, type AuthUser } from '../common/auth.decorators';
import { ActivityService } from '../common/common.module';
import { badRequest, conflict } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';

const audienceQuery = z.object({ audience: z.enum(AUDIENCES).default('ALL'), city: z.string().trim().max(60).default('') });
const listQuery = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
const BATCH = 200;
const AT_ONCE = 5;

/** Messages to everyone, one kind of user, or one city. */
@Controller('admin/announcements')
export class AnnouncementsController {
  private readonly logger = new Logger('Announcements');
  constructor(
    private readonly prisma: PrismaService,
    private readonly channels: ChannelsService,
    private readonly activity: ActivityService,
  ) {}

  @Can('announce')
  @Get()
  async list(@Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const [total, items, on] = await Promise.all([
      this.prisma.announcement.count(),
      this.prisma.announcement.findMany({ orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.channels.switchedOn(),
    ]);
    return { total, items, channels: on };
  }

  /** How many people a message would reach, before it is sent. */
  @Can('announce')
  @Get('audience')
  async audience(@Query(zod(audienceQuery)) q: z.infer<typeof audienceQuery>) {
    const where = this.who(q.audience, q.city);
    const [people, withEmail] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: { ...where, emailVerifiedAt: { not: null }, emailUpdates: true } }),
    ]);
    return { people, withEmail };
  }

  @Can('announce')
  @Post()
  async send(@CurrentUser() staff: AuthUser, @Body(zod(announcementSchema)) body: AnnouncementInput) {
    const on = await this.channels.switchedOn();
    for (const c of ['push', 'sms', 'email'] as const) {
      if (body[c] && !on[c]) throw badRequest('CHANNEL_OFF', 'common.somethingWrong', { [c]: `Turn on ${c === 'sms' ? 'SMS' : c} under Settings, Notifications first.` });
    }
    // A double tap on Send must not message everyone twice.
    const twin = await this.prisma.announcement.findFirst({ where: { titleEn: body.titleEn, bodyEn: body.bodyEn, audience: body.audience, city: body.city || null, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } }, select: { id: true } });
    if (twin) throw conflict('ANNOUNCEMENT_REPEATED');
    const people = await this.prisma.user.findMany({ where: this.who(body.audience, body.city), select: { id: true, locale: true }, orderBy: { id: 'asc' } });
    if (!people.length) throw badRequest('NOBODY', 'common.somethingWrong', { audience: 'Nobody matches this audience.' });
    const a = await this.prisma.announcement.create({ data: { ...body, city: body.city || null, recipients: people.length, sentById: staff.id } });
    await this.activity.log(staff.id, 'announcement.sent', 'Announcement', a.id, { audience: body.audience, city: body.city, people: people.length });
    void this.run(a.id, body, people);
    return a;
  }

  private async run(id: string, a: AnnouncementInput, people: { id: string; locale: string }[]) {
    try {
      for (let i = 0; i < people.length; i += BATCH) {
        const batch = people.slice(i, i + BATCH).map((p) => ({ id: p.id, params: p.locale === 'ne' ? { title: a.titleNe, body: a.bodyNe } : { title: a.titleEn, body: a.bodyEn } }));
        await this.prisma.notification.createMany({
          data: batch.map((p) => ({ userId: p.id, event: 'announcement', titleKey: 'notifications.announcement.title', bodyKey: 'notifications.announcement.body', params: p.params, entityType: 'Announcement', entityId: id })),
        });
        if (a.push || a.sms || a.email) {
          for (let j = 0; j < batch.length; j += AT_ONCE) {
            await Promise.all(batch.slice(j, j + AT_ONCE).map((p) => this.channels.deliver(p.id, { event: 'announcement', params: p.params, entityType: 'Announcement', entityId: id }, { push: a.push, sms: a.sms, email: a.email })));
          }
        }
        await this.prisma.announcement.update({ where: { id }, data: { sent: { increment: batch.length } } });
      }
      await this.prisma.announcement.update({ where: { id }, data: { finishedAt: new Date() } });
    } catch (e) {
      this.logger.error(`Announcement ${id} stopped: ${(e as Error).message}`);
    }
  }

  private who(audience: (typeof AUDIENCES)[number], city: string): Prisma.UserWhereInput {
    const place = { equals: city, mode: 'insensitive' as const };
    return {
      status: 'ACTIVE',
      role: audience === 'ALL' ? { in: ['CUSTOMER', 'WORKER', 'SUPPLIER'] } : audience,
      ...(city ? { OR: [{ addresses: { some: { city: place } } }, { workerProfile: { city: place } }, { shop: { city: place } }] } : {}),
    };
  }
}
