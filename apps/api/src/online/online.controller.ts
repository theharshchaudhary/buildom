import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { GATEWAYS, GATEWAY_DEFS, ONLINE_STATUSES, payOnlineSchema, translate, type Gateway, type Locale, type PayOnlineInput } from '@buildom/shared';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Can, CurrentUser, Public, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, NotificationsService } from '../common/common.module';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { config } from '../config';
import { ContentService } from '../content/content.service';
import { GatewaysService } from './gateways.service';
import { OnlineService } from './online.service';
import { refundDue } from './refunds';

const saveSchema = z.object({ enabled: z.boolean(), values: z.record(z.string(), z.string().max(2000)) });
const listQuery = z.object({
  show: z.enum(['all', 'refunds', ...ONLINE_STATUSES]).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const settleSchema = z.object({ reference: z.string().trim().max(120).optional() });
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** How this server is reached from outside; nginx passes the host and protocol on. */
const siteOf = (req: Request) => config.publicUrl || `${req.get('x-forwarded-proto')?.split(',')[0] ?? req.protocol}://${req.get('host')}`;

@Controller()
export class OnlineController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly online: OnlineService,
    private readonly gateways: GatewaysService,
    private readonly content: ContentService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- the app ----------

  @Roles('CUSTOMER', 'WORKER')
  @Post('pay/online')
  start(@CurrentUser() u: AuthUser, @Body(zod(payOnlineSchema)) body: PayOnlineInput, @Req() req: Request) {
    return this.online.start(u.id, body, siteOf(req));
  }

  @Roles('CUSTOMER', 'WORKER')
  @Get('pay/online/:id')
  async state(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    if (!(await this.prisma.onlinePayment.findFirst({ where: { id, userId: u.id }, select: { id: true } }))) throw notFound('Payment');
    const p = await this.online.refresh(id);
    return { id: p.id, status: p.status, amount: p.amount, gateway: p.gateway, reference: p.reference };
  }

  // ---------- pages in the phone's browser ----------

  /** eSewa has no payment link: the browser has to post a signed form to it. */
  @Public()
  @Get('pay/online/:id/open')
  async open(@Param('id') id: string, @Res() res: Response) {
    const p = await this.prisma.onlinePayment.findUnique({ where: { id }, include: { user: { select: { locale: true } } } });
    if (!p || p.status !== 'STARTED' || p.gateway !== 'ESEWA') return this.result(res, p, p?.user.locale);
    const site = siteOf(res.req);
    const form = await this.gateways.esewaForm(p, `${site}/api/v1/pay/online/${p.id}/return`);
    const inputs = Object.entries(form.fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${escapeHtml(v)}">`).join('');
    const nonce = randomBytes(16).toString('base64');
    const name = GATEWAY_DEFS.ESEWA.label;
    return this.page(res, 'eSewa', `<form id="f" method="post" action="${escapeHtml(form.action)}">${inputs}<button>${escapeHtml(translate(this.locale(p.user.locale), 'online.payWith', { name }))}</button></form><script nonce="${nonce}">document.getElementById('f').submit()</script>`, nonce);
  }

  /** eSewa and Khalti send people here, paid or not. The provider's server decides which. */
  @Public()
  @Get('pay/online/:id/return')
  async back(@Param('id') id: string, @Res() res: Response) {
    const row = await this.prisma.onlinePayment.findUnique({ where: { id }, select: { user: { select: { locale: true } } } });
    return this.result(res, row ? await this.online.refresh(id) : null, row?.user.locale);
  }

  private result(res: Response, p: { status: string; bookingId: string | null; orderId: string | null; gateway: string } | null, saved?: string) {
    const locale = this.locale(saved);
    const good = p?.status === 'PAID' || p?.status === 'REFUNDED';
    const text = good ? 'online.paid' : p?.status === 'STARTED' ? 'online.checking' : 'online.failed';
    const link = p ? `buildom:///${p.bookingId ? `booking/${p.bookingId}` : `orders/${p.orderId}`}` : 'buildom:///';
    return this.page(
      res,
      translate(locale, text),
      `<div class="mark ${good ? 'ok' : ''}">${good ? '&#10003;' : p?.status === 'STARTED' ? '&#8230;' : '!'}</div><h1>${escapeHtml(translate(locale, text))}</h1><a class="btn" href="${link}">${escapeHtml(translate(locale, 'online.backToApp', { name: translate(locale, 'common.appName') }))}</a>`,
    );
  }

  private async page(res: Response, title: string, body: string, nonce?: string) {
    const { primary } = await this.content.brand();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'${nonce ? `; script-src 'nonce-${nonce}'` : ''}`);
    res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>
body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#14213d;background:#f5f7fb;text-align:center;padding:24px;box-sizing:border-box}
h1{font-size:20px;line-height:1.4;max-width:320px;margin:0 0 24px}.mark{width:72px;height:72px;border-radius:50%;background:#98a2b3;color:#fff;font-size:36px;line-height:72px;margin:0 0 20px}.ok{background:#12805c}
.btn,button{display:inline-block;background:${primary};color:#fff;border:0;border-radius:14px;padding:16px 28px;font-size:16px;font-weight:600;text-decoration:none}</style></head><body>${body}</body></html>`);
  }

  private locale(v?: string): Locale {
    return v === 'ne' ? 'ne' : 'en';
  }

  // ---------- staff: the payments ----------

  @Can('money.view')
  @Get('admin/online-payments')
  async list(@Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const where: Prisma.OnlinePaymentWhereInput = q.show === 'all' ? {} : q.show === 'refunds' ? refundDue : { status: q.show };
    const [total, items, refunds] = await Promise.all([
      this.prisma.onlinePayment.count({ where }),
      this.prisma.onlinePayment.findMany({
        where,
        orderBy: { createdAt: q.show === 'refunds' ? 'asc' : 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          user: { select: { id: true, fullName: true, phone: true } },
          milestone: { select: { title: true, doneAt: true } },
          booking: { select: { id: true, status: true, job: { select: { title: true } }, worker: { select: { user: { select: { id: true, fullName: true } } } } } },
          order: { select: { id: true, status: true, shop: { select: { id: true, name: true } } } },
        },
      }),
      this.prisma.onlinePayment.aggregate({ where: refundDue, _count: true, _sum: { amount: true } }),
    ]);
    const due = new Set((await this.prisma.onlinePayment.findMany({ where: { AND: [refundDue, { id: { in: items.map((i) => i.id) } }] }, select: { id: true } })).map((r) => r.id));
    return { total, items: items.map(({ payUrl: _u, providerRef: _r, ...i }) => ({ ...i, refundDue: due.has(i.id) })), refunds: { count: refunds._count, amount: refunds._sum.amount ?? 0 } };
  }

  /** Asks the provider again, for someone who says they paid. */
  @Can('money.view')
  @Post('admin/online-payments/:id/check')
  @HttpCode(200)
  async recheck(@Param('id') id: string) {
    const p = await this.online.refresh(id);
    return { status: p.status };
  }

  /** Staff sent the money back themselves, from the merchant account. */
  @Can('money.manage')
  @Post('admin/online-payments/:id/refunded')
  @HttpCode(200)
  async refunded(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(settleSchema)) body: z.infer<typeof settleSchema>) {
    const { count } = await this.prisma.onlinePayment.updateMany({ where: { AND: [refundDue, { id }] }, data: { status: 'REFUNDED', refundedAt: new Date() } });
    if (!count) throw conflict('PAYMENT_CHANGED');
    const p = await this.prisma.onlinePayment.findUniqueOrThrow({ where: { id } });
    // Receipts and totals must not count money that went back.
    await this.prisma.payment.updateMany({ where: { onlinePaymentId: id }, data: { status: 'REJECTED' } });
    await this.activity.log(staff.id, 'payment.refunded', 'OnlinePayment', id, { amount: p.amount, reference: body.reference });
    await this.notifications.notify(p.userId, 'payment.refunded', {
      ...(p.bookingId ? { entityType: 'Booking', entityId: p.bookingId } : { entityType: 'Order', entityId: p.orderId! }),
      params: { amount: p.amount.toLocaleString('en-IN'), method: GATEWAY_DEFS[p.gateway as Gateway].label },
    });
    return { ok: true };
  }

  /** The job fell through, but staff decided the worker or shop keeps this money and passed it on. */
  @Can('money.manage')
  @Post('admin/online-payments/:id/released')
  @HttpCode(200)
  async released(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(settleSchema)) body: z.infer<typeof settleSchema>) {
    const { count } = await this.prisma.onlinePayment.updateMany({ where: { AND: [refundDue, { id, surplus: false }] }, data: { paidOutAt: new Date() } });
    if (!count) throw conflict('PAYMENT_CHANGED');
    const p = await this.prisma.onlinePayment.findUniqueOrThrow({ where: { id }, include: { booking: { select: { worker: { select: { userId: true } } } }, order: { select: { shop: { select: { userId: true } } } } } });
    await this.activity.log(staff.id, 'payment.released', 'OnlinePayment', id, { amount: p.amount, reference: body.reference });
    await this.notifications.notify((p.booking?.worker.userId ?? p.order?.shop.userId)!, 'payout.sent', { params: { amount: p.amount.toLocaleString('en-IN'), reference: body.reference || '-' } });
    return { ok: true };
  }

  // ---------- staff: merchant accounts ----------

  @Can('integrations')
  @Get('admin/gateways')
  settings() {
    return this.gateways.view();
  }

  /** The audit log says who changed it, never what was entered. */
  @Can('integrations')
  @Put('admin/gateways/:gateway')
  async save(@CurrentUser() staff: AuthUser, @Param('gateway') name: string, @Body(zod(saveSchema)) body: z.infer<typeof saveSchema>) {
    const gateway = GATEWAYS.find((g) => g === name);
    if (!gateway) throw notFound('Gateway');
    const { was, now, mode } = await this.gateways.save(gateway, body, staff.id);
    await this.activity.log(staff.id, was === now ? 'gateway.update' : now ? 'gateway.on' : 'gateway.off', 'AppSetting', `gateway.${gateway}`, { mode });
    await this.content.changed();
    return this.gateways.view();
  }
}
