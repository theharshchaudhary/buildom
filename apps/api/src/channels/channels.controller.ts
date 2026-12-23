import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CHANNELS, UPDATE_GROUP_KEYS, normalizePhone, translate, type Channel, type ChannelRoutes } from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, type AuthUser } from '../common/auth.decorators';
import { ActivityService } from '../common/common.module';
import { badRequest, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { ChannelsService } from './channels.service';

const saveSchema = z.object({ enabled: z.boolean(), values: z.record(z.string(), z.string().max(20_000)) });
const testSchema = z.object({ to: z.string().trim().min(3).max(200) });
const switches = z.object({ push: z.boolean(), sms: z.boolean(), email: z.boolean() });
const routesSchema = z.object(Object.fromEntries(UPDATE_GROUP_KEYS.map((g) => [g, switches])) as Record<string, typeof switches>);
const logQuery = z.object({
  failed: z.enum(['1']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Settings, Notifications in the admin panel. These hold credentials. */
@Can('integrations')
@Controller('admin/channels')
export class ChannelsController {
  constructor(
    private readonly channels: ChannelsService,
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  @Get()
  read() {
    return this.channels.view();
  }

  @Get('deliveries')
  async deliveries(@Query(zod(logQuery)) q: z.infer<typeof logQuery>) {
    const where = q.failed ? { ok: false } : {};
    const [total, items] = await Promise.all([
      this.prisma.delivery.count({ where }),
      this.prisma.delivery.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    return { total, items };
  }

  @Put('routes')
  async routes(@CurrentUser() admin: AuthUser, @Body(zod(routesSchema)) body: ChannelRoutes) {
    await this.channels.saveRoutes(body, admin.id);
    await this.activity.log(admin.id, 'channel.routes', 'AppSetting', 'channel.routes');
    return this.channels.view();
  }

  /** The audit log says who changed a channel, never what was entered. */
  @Put(':channel')
  async save(@CurrentUser() admin: AuthUser, @Param('channel') name: string, @Body(zod(saveSchema)) body: z.infer<typeof saveSchema>) {
    const channel = this.known(name);
    const { was, now } = await this.channels.save(channel, body, admin.id);
    const action = was === now ? 'channel.update' : now ? 'channel.on' : 'channel.off';
    await this.activity.log(admin.id, action, 'AppSetting', `channel.${channel}`);
    return this.channels.view();
  }

  /** Uses the saved settings, even while the channel is off, and reports the provider's own error. */
  @Post(':channel/test')
  @HttpCode(200)
  async test(@Param('channel') name: string, @Body(zod(testSchema)) { to }: z.infer<typeof testSchema>) {
    const channel = this.known(name);
    const text = `This is a test from the ${translate('en', 'common.appName')} admin panel.`;
    try {
      if (channel === 'email') {
        if (!z.string().email().safeParse(to).success) throw new Error('Enter an email address.');
        await this.channels.sendEmail(to, `${translate('en', 'common.appName')} test`, text, 'test');
      } else {
        const phone = normalizePhone(to);
        if (!phone) throw new Error('Enter a Nepal mobile number.');
        if (channel === 'sms') await this.channels.sendSms(phone, text, 'test');
        else {
          const user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true, fullName: true } });
          if (!user) throw new Error('Nobody has an account with that number.');
          const reached = await this.channels.sendPushTo(user, { title: `${translate('en', 'common.appName')} test`, body: text }, 'test');
          if (!reached) throw new Error(`${user.fullName} is not logged in on a phone that allows notifications.`);
        }
      }
    } catch (e) {
      throw badRequest('TEST_FAILED', 'common.somethingWrong', { to: (e as Error).message });
    }
    return { ok: true };
  }

  private known(name: string): Channel {
    const c = CHANNELS.find((x) => x === name);
    if (!c) throw notFound('Channel');
    return c;
  }
}
