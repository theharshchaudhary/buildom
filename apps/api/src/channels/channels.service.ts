import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Channel as DbChannel } from '@prisma/client';
import {
  CHANNELS,
  CHANNEL_DEFS,
  UPDATE_GROUP_KEYS,
  defaultRoutes,
  groupOf,
  translate,
  type Channel,
  type ChannelDefinition,
  type ChannelRoutes,
  type Locale,
} from '@buildom/shared';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { createTransport } from 'nodemailer';
import { config } from '../config';
import { badRequest } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { parseGoogleServices, parseServiceAccount, sendPush, type FirebaseApp } from './firebase';

const CACHE_MS = 30_000;
const DAY_MS = 86_400_000;
const TIMEOUT_MS = 10_000;
const ROUTES_KEY = 'channel.routes';

interface Stored {
  enabled: boolean;
  values: Record<string, string>;
  secrets: Record<string, string>;
}
interface Loaded {
  enabled: boolean;
  /** Everything required is filled in and readable. */
  ready: boolean;
  /** Secrets included. Never return this from an endpoint. */
  values: Record<string, string>;
}
export interface Update {
  event: string;
  params?: Record<string, string | number>;
  entityType?: string;
  entityId?: string;
}

// ---------- secrets at rest ----------

const KEY = Buffer.from(hkdfSync('sha256', config.jwtRefreshSecret, '', 'buildom-channel-secrets', 32));

function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
/** Null when it was saved under another server secret; staff then have to enter it again. */
function decrypt(stored: string): string | null {
  try {
    const b = Buffer.from(stored, 'base64');
    const d = createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

const maskPhone = (p: string) => p.replace(/^(\+977)?(\d{2})\d+(\d{3})$/, '$2•••••$3');
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, '$1•••$2');
const reason = (e: unknown) => {
  const err = e as Error & { cause?: { code?: string } };
  if (err.name === 'TimeoutError') return 'No answer in time.';
  return (err.cause?.code ? `${err.message} (${err.cause.code})` : err.message || 'Unknown error').slice(0, 300);
};
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Push, SMS and email. Settings come from the admin panel. */
@Injectable()
export class ChannelsService {
  private readonly logger = new Logger('Channels');
  private cache: { at: number; channels: Record<Channel, Loaded>; routes: ChannelRoutes } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  // ---------- settings ----------

  private async load() {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache;
    const rows = await this.prisma.appSetting.findMany({ where: { key: { startsWith: 'channel.' } } });
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    const channels = Object.fromEntries(CHANNELS.map((c) => [c, this.open(c, byKey.get(`channel.${c}`) as Stored | undefined)])) as Record<Channel, Loaded>;
    const routes = defaultRoutes();
    const saved = byKey.get(ROUTES_KEY) as Partial<ChannelRoutes> | undefined;
    for (const g of UPDATE_GROUP_KEYS) Object.assign(routes[g], saved?.[g]);
    this.cache = { at: Date.now(), channels, routes };
    return this.cache;
  }

  private open(channel: Channel, s: Stored | undefined): Loaded {
    const def: ChannelDefinition = CHANNEL_DEFS[channel];
    const values: Record<string, string> = {};
    for (const [k, f] of Object.entries(def.fields)) {
      const v = f.secret ? (s?.secrets[k] ? decrypt(s.secrets[k]) : null) : s?.values[k];
      if (v) values[k] = v;
      else if (f.default !== undefined) values[k] = f.default;
    }
    return { enabled: s?.enabled ?? false, ready: Object.entries(def.fields).every(([k, f]) => !f.required || values[k]), values };
  }

  /** For the panel. Secrets are only reported as present or not. */
  async view() {
    const { channels, routes } = await this.load();
    return {
      channels: Object.fromEntries(
        CHANNELS.map((c) => {
          const { enabled, ready, values } = channels[c];
          const fields: Record<string, { value?: string; saved: boolean }> = {};
          for (const [k, f] of Object.entries(CHANNEL_DEFS[c].fields as ChannelDefinition['fields'])) {
            fields[k] = f.secret ? { saved: !!values[k] } : { value: values[k] ?? '', saved: !!values[k] };
          }
          return [c, { enabled, ready, fields }];
        }),
      ),
      routes,
    };
  }

  /** An empty secret keeps the saved one, since the panel never shows it. */
  async save(channel: Channel, input: { enabled: boolean; values: Record<string, string> }, staffId: string) {
    const def: ChannelDefinition = CHANNEL_DEFS[channel];
    const key = `channel.${channel}`;
    const old = ((await this.prisma.appSetting.findUnique({ where: { key } }))?.value ?? undefined) as Stored | undefined;
    const next: Stored = { enabled: input.enabled, values: {}, secrets: { ...old?.secrets } };
    for (const [k, f] of Object.entries(def.fields)) {
      const v = (input.values[k] ?? '').trim();
      if (f.type === 'number' && v && !/^\d{1,6}$/.test(v)) throw this.invalid(k, `${f.label} must be a whole number.`);
      if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw this.invalid(k, `${f.label} must be an email address.`);
      if (f.secret) {
        if (v) next.secrets[k] = encrypt(v);
      } else if (v) next.values[k] = v;
    }
    const opened = this.open(channel, next);
    if (channel === 'push') this.checkFirebase(opened.values);
    if (next.enabled && !opened.ready) {
      const missing = Object.entries(def.fields).find(([k, f]) => f.required && !opened.values[k])!;
      throw this.invalid(missing[0], `Fill in ${missing[1].label} before turning this on.`);
    }
    await this.store(key, next, staffId);
    return { was: old?.enabled ?? false, now: next.enabled };
  }

  async saveRoutes(routes: ChannelRoutes, staffId: string) {
    await this.store(ROUTES_KEY, routes, staffId);
  }

  private async store(key: string, value: object, staffId: string) {
    await this.prisma.appSetting.upsert({ where: { key }, create: { key, value, updatedById: staffId }, update: { value, updatedById: staffId } });
    this.cache = null;
  }

  private checkFirebase(v: Record<string, string>) {
    let app: FirebaseApp | undefined;
    try {
      if (v.googleServices) app = parseGoogleServices(v.googleServices);
    } catch (e) {
      throw this.invalid('googleServices', (e as Error).message);
    }
    try {
      const account = v.serviceAccount ? parseServiceAccount(v.serviceAccount) : undefined;
      if (app && account && app.projectId !== account.projectId) {
        throw new Error(`The two files are from different Firebase projects: ${app.projectId} and ${account.projectId}.`);
      }
    } catch (e) {
      throw this.invalid('serviceAccount', (e as Error).message);
    }
  }

  private invalid(field: string, message: string) {
    return badRequest('INVALID_CHANNEL', 'common.somethingWrong', { [field]: message });
  }

  // ---------- what the rest of the API needs to know ----------

  /**
   * live: codes go out as real texts. console: no provider, so development and the demo
   * print them. broken: switched on in the panel but unusable, which must not fall back
   * to handing codes to the app.
   */
  async smsState(): Promise<'live' | 'console' | 'broken'> {
    const { sms } = (await this.load()).channels;
    if (sms.enabled) return sms.ready ? 'live' : 'broken';
    return config.smsProvider === 'console' ? 'console' : 'live';
  }

  async emailReady() {
    const { email } = (await this.load()).channels;
    return email.enabled && email.ready;
  }

  /** What the app needs to connect to Firebase, or null while push is off. */
  async pushApp(): Promise<FirebaseApp | null> {
    const { push } = (await this.load()).channels;
    return push.enabled && push.ready ? parseGoogleServices(push.values.googleServices) : null;
  }

  // ---------- sending ----------

  /** Throws when the text could not be handed over. */
  async sendSms(to: string, text: string, event: string) {
    if (event !== 'test' && (await this.smsState()) === 'console') {
      this.logger.log(`[dev SMS to ${to}] ${text}`);
      return;
    }
    await this.logged('SMS', event, maskPhone(to), async () => {
      const { sms } = (await this.load()).channels;
      const local = to.replace(/^\+977/, '');
      if (sms.enabled || event === 'test') {
        if (!sms.ready) throw new Error('Aakash SMS is not set up.');
        await this.withinSmsLimit(Number(sms.values.dailyLimit));
        await this.aakash(sms.values.authToken, local, text);
      } else await this.sparrow(local, text);
    });
  }

  private async withinSmsLimit(limit: number) {
    if (!limit) return;
    const sent = await this.prisma.delivery.count({ where: { channel: 'SMS', ok: true, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (sent >= limit) throw new Error(`The limit of ${limit} texts in 24 hours is reached.`);
  }

  /** Aakash answers HTTP 200 even when it refuses, so the body decides. */
  private async aakash(token: string, to: string, text: string) {
    const res = await fetch(config.aakashUrl, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({ auth_token: token, to, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => null)) as { error?: boolean; message?: string; data?: { valid?: unknown[]; invalid?: unknown[] } } | null;
    if (!data) throw new Error(`Aakash SMS answered HTTP ${res.status}.`);
    if (!res.ok || data.error !== false) throw new Error(`Aakash SMS: ${data.message ?? `HTTP ${res.status}`}`);
    if (data.data?.invalid?.length && !data.data.valid?.length) throw new Error('Aakash SMS does not accept that number.');
  }

  private async sparrow(to: string, text: string) {
    const res = await fetch('https://api.sparrowsms.com/v2/sms/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: config.sparrowToken, from: config.sparrowFrom, to, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Sparrow SMS answered HTTP ${res.status}.`);
  }

  async sendEmail(to: string, subject: string, text: string, event: string, locale: Locale = 'en') {
    await this.logged('EMAIL', event, maskEmail(to), async () => {
      const { email } = (await this.load()).channels;
      if (!email.ready || (!email.enabled && event !== 'test')) throw new Error('Email is not set up.');
      const v = email.values;
      const port = Number(v.port);
      const local = ['localhost', '127.0.0.1'].includes(v.host);
      const transport = createTransport({
        host: v.host,
        port,
        secure: port === 465,
        requireTLS: port !== 465 && !local, // never send the password unencrypted
        ...(v.user ? { auth: { user: v.user, pass: v.password ?? '' } } : {}),
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: 2 * TIMEOUT_MS,
      });
      const footer = event === 'code' || event === 'test' ? '' : translate(locale, 'mail.footer');
      try {
        await transport.sendMail({
          from: { name: v.fromName, address: v.fromEmail },
          to,
          subject,
          text: [text, footer].filter(Boolean).join('\n\n'),
          html: `<div style="max-width:520px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;color:#14213d;line-height:1.6">
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">Buildom</p>
<p style="font-size:17px;font-weight:bold;margin:0 0 8px">${escapeHtml(subject)}</p>
<p style="margin:0 0 24px;white-space:pre-line">${escapeHtml(text)}</p>
${footer ? `<p style="font-size:12px;color:#667085;margin:0">${escapeHtml(footer)}</p>` : ''}</div>`,
        });
      } finally {
        transport.close();
      }
    });
  }

  /** Every phone this person is logged in on. Returns how many it reached. */
  async sendPushTo(user: { id: string; fullName: string }, m: { title: string; body: string; data?: Record<string, string>; tag?: string }, event: string): Promise<number> {
    const { push } = (await this.load()).channels;
    if (!push.ready || (!push.enabled && event !== 'test')) throw new Error('Push notifications are not set up.');
    const tokens = await this.prisma.pushToken.findMany({ where: { userId: user.id }, select: { token: true } });
    if (!tokens.length) return 0;
    let reached = 0;
    await this.logged('PUSH', event, user.fullName, async () => {
      const account = parseServiceAccount(push.values.serviceAccount);
      const results = await Promise.all(
        tokens.map(({ token }) => sendPush(account, token, { ...m, data: m.data ?? {} }).then((r) => ({ token, ...r }), (e) => ({ token, ok: false, gone: false, error: reason(e) }))),
      );
      const gone = results.filter((r) => r.gone).map((r) => r.token);
      if (gone.length) await this.prisma.pushToken.deleteMany({ where: { token: { in: gone } } });
      reached = results.filter((r) => r.ok).length;
      const failed = results.find((r) => !r.ok);
      if (!reached && failed) throw new Error(failed.gone ? 'The app was removed from this phone.' : `Firebase: ${failed.error}`);
    });
    return reached;
  }

  private async logged(channel: DbChannel, event: string, target: string, send: () => Promise<void>) {
    const write = (ok: boolean, error?: string) =>
      this.prisma.delivery.create({ data: { channel, event, target, ok, error } }).catch((e) => this.logger.error(`Could not log a delivery: ${(e as Error).message}`));
    try {
      await send();
    } catch (e) {
      const why = reason(e);
      this.logger.warn(`${channel} ${event} failed: ${why}`);
      await write(false, why);
      throw new Error(why);
    }
    await write(true);
  }

  /** Sends one in-app notification out through the channels staff chose for it. Never throws. */
  async deliver(userId: string, u: Update): Promise<void> {
    try {
      const { channels, routes } = await this.load();
      const group = groupOf(u.event);
      if (!group) return;
      const on = (c: Channel) => channels[c].enabled && channels[c].ready && routes[group][c];
      if (!CHANNELS.some(on)) return;
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, phone: true, email: true, emailVerifiedAt: true, emailUpdates: true, locale: true, status: true },
      });
      if (!user || user.status === 'SUSPENDED') return;
      const locale: Locale = user.locale === 'ne' ? 'ne' : 'en';
      const title = translate(locale, `notifications.${u.event}.title`, u.params);
      const body = translate(locale, `notifications.${u.event}.body`, u.params);
      const data: Record<string, string> = { ...(u.entityType ? { entityType: u.entityType } : {}), ...(u.entityId ? { entityId: u.entityId } : {}) };
      await Promise.allSettled([
        on('push') ? this.sendPushTo(user, { title, body, data, ...(group === 'messages' && u.entityId ? { tag: `chat-${u.entityId}` } : {}) }, u.event) : null,
        on('sms') ? this.sendSms(user.phone, `Buildom: ${title}. ${body}`.slice(0, 300), u.event) : null,
        on('email') && user.email && user.emailVerifiedAt && user.emailUpdates ? this.sendEmail(user.email, title, body, u.event, locale) : null,
      ]);
    } catch (e) {
      this.logger.error(`Could not deliver ${u.event}: ${reason(e)}`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async tidy() {
    await this.prisma.delivery.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 30 * DAY_MS) } } });
    // Phones that have not opened the app for a long time.
    await this.prisma.pushToken.deleteMany({ where: { seenAt: { lt: new Date(Date.now() - 90 * DAY_MS) } } });
  }
}
