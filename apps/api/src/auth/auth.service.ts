import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { OtpPurpose, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { SignupCompleteInput } from '@buildom/shared';
import { config } from '../config';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { ActivityService } from '../common/common.module';
import { badRequest, conflict, forbidden, tooMany, unauthorized } from '../common/errors';
import { SmsService } from './sms.service';

const BCRYPT_ROUNDS = 12;
// Compared against when the phone is unknown, so response time doesn't reveal which numbers exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const hmac = (value: string) => createHmac('sha256', config.jwtRefreshSecret).update(value).digest('hex');

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}
export type PublicUser = Pick<User, 'id' | 'phone' | 'fullName' | 'role' | 'locale' | 'email'>;

const toPublic = (u: User): PublicUser => ({
  id: u.id,
  phone: u.phone,
  fullName: u.fullName,
  role: u.role,
  locale: u.locale,
  email: u.email,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sms: SmsService,
    private readonly activity: ActivityService,
    private readonly settings: SettingsService,
  ) {}

  /** Wrong-password counts per phone. In memory is enough: the API runs as one process. */
  private readonly failedLogins = new Map<string, { count: number; until: number }>();

  // ---------- OTP ----------

  /** Sends a 6-digit code. In dev (console SMS) the code is also returned so apps can be tested without SMS. */
  async sendOtp(phone: string, purpose: OtpPurpose) {
    const { ttlMinutes, resendCooldownSeconds, maxPerHour } = config.otp;
    const now = Date.now();
    const recent = await this.prisma.otpCode.findMany({
      where: { phone, purpose, createdAt: { gte: new Date(now - 3600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (recent[0] && now - recent[0].createdAt.getTime() < resendCooldownSeconds * 1000) {
      throw tooMany('OTP_COOLDOWN', 'errors.otpCooldown');
    }
    if (recent.length >= maxPerHour) throw tooMany('OTP_LIMIT', 'errors.otpCooldown');

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.prisma.otpCode.create({
      data: { phone, purpose, codeHash: hmac(`${phone}:${code}`), expiresAt: new Date(now + ttlMinutes * 60_000) },
    });
    await this.sms.send(phone, `Your Buildom code is ${code}. It expires in ${ttlMinutes} minutes. Do not share it.`);

    // On a public demo server the code may be handed back for sign-up only. Returning a
    // reset code would let anyone who knows a phone number take over that account.
    const devCode =
      config.smsProvider === 'console' && (!config.isProd || (config.demoAllowConsoleOtp && purpose === 'SIGNUP'))
        ? code
        : undefined;
    return { sentTo: phone, cooldownSeconds: resendCooldownSeconds, ...(devCode ? { devCode } : {}) };
  }

  /** Checks and consumes the latest code. Wrong guesses count against it. */
  private async verifyOtp(phone: string, purpose: OtpPurpose, code: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.expiresAt < new Date()) throw badRequest('OTP_WRONG', 'errors.otpWrong');
    if (otp.attempts >= config.otp.maxAttempts) throw tooMany('OTP_TOO_MANY', 'errors.otpTooMany');

    const expected = Buffer.from(otp.codeHash, 'hex');
    const actual = Buffer.from(hmac(`${phone}:${code}`), 'hex');
    if (!timingSafeEqual(expected, actual)) {
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw badRequest('OTP_WRONG', 'errors.otpWrong');
    }
    // Conditional update so a code can't be used twice by concurrent requests.
    const { count } = await this.prisma.otpCode.updateMany({
      where: { id: otp.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (count === 0) throw badRequest('OTP_WRONG', 'errors.otpWrong');
  }

  // ---------- sign-up / login ----------

  async signupStart(phone: string) {
    if (!(await this.settings.get('signupsOpen'))) throw forbidden('SIGNUPS_CLOSED', 'errors.signupsClosed');
    const exists = await this.prisma.user.findUnique({ where: { phone }, select: { id: true } });
    if (exists) throw conflict('PHONE_TAKEN', 'errors.phoneTaken');
    return this.sendOtp(phone, 'SIGNUP');
  }

  async signupComplete(input: SignupCompleteInput): Promise<AuthTokens> {
    if (!(await this.settings.get('signupsOpen'))) throw forbidden('SIGNUPS_CLOSED', 'errors.signupsClosed');
    const exists = await this.prisma.user.findUnique({ where: { phone: input.phone }, select: { id: true } });
    if (exists) throw conflict('PHONE_TAKEN', 'errors.phoneTaken');
    await this.verifyOtp(input.phone, 'SIGNUP', input.code);

    const user = await this.prisma.user.create({
      data: {
        phone: input.phone,
        phoneVerifiedAt: new Date(),
        fullName: input.fullName,
        passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
        role: input.role,
        locale: input.locale,
        ...(input.role === 'WORKER' ? { workerProfile: { create: {} } } : {}),
        ...(input.role === 'SUPPLIER' ? { shop: { create: { name: input.fullName } } } : {}),
      },
    });
    await this.activity.log(user.id, 'auth.signup', 'User', user.id, { role: user.role });
    return this.issueTokens(user);
  }

  async login(phone: string, password: string): Promise<AuthTokens> {
    this.assertNotLocked(phone);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      this.recordFailure(phone);
      throw unauthorized('BAD_CREDENTIALS', 'errors.badCredentials');
    }
    this.failedLogins.delete(phone);
    if (user.status === 'SUSPENDED') throw forbidden('ACCOUNT_SUSPENDED', 'errors.accountSuspended');
    return this.issueTokens(user);
  }

  private assertNotLocked(phone: string) {
    const f = this.failedLogins.get(phone);
    if (f && f.until < Date.now()) this.failedLogins.delete(phone);
    else if (f && f.count >= config.login.maxFailures) throw tooMany('LOGIN_LOCKED', 'errors.loginLocked');
  }

  private recordFailure(phone: string) {
    // Keep the map bounded if someone sprays random numbers.
    if (this.failedLogins.size > 10_000) {
      for (const [k, v] of this.failedLogins) if (v.until < Date.now()) this.failedLogins.delete(k);
    }
    const count = (this.failedLogins.get(phone)?.count ?? 0) + 1;
    this.failedLogins.set(phone, { count, until: Date.now() + config.login.lockMinutes * 60_000 });
  }

  /** Change password while logged in. Signs out every device; the caller gets fresh tokens. */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    this.assertNotLocked(user.phone);
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      this.recordFailure(user.phone);
      throw badRequest('CURRENT_PASSWORD_WRONG', 'errors.currentPasswordWrong');
    }
    await this.setPassword(userId, newPassword);
    await this.activity.log(userId, 'auth.password_changed', 'User', userId);
    return this.issueTokens(user);
  }

  /** Sets a new password and signs the person out everywhere. */
  async setPassword(userId: string, password: string) {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
  }

  /**
   * Always answers the same way, so it can't be used to check which numbers have accounts.
   * Needs real SMS in production. Staff accounts never reset by code.
   */
  async resetStart(phone: string) {
    if (config.isProd && config.smsProvider === 'console') throw forbidden('RESET_UNAVAILABLE', 'errors.resetUnavailable');
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { role: true } });
    if (!user || user.role === 'ADMIN' || user.role === 'OPS') return { sentTo: phone, cooldownSeconds: config.otp.resendCooldownSeconds };
    return this.sendOtp(phone, 'RESET_PASSWORD');
  }

  async resetComplete(phone: string, code: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user || user.role === 'ADMIN' || user.role === 'OPS') throw badRequest('OTP_WRONG', 'errors.otpWrong');
    await this.verifyOtp(phone, 'RESET_PASSWORD', code);
    await this.setPassword(user.id, password);
    this.failedLogins.delete(phone);
    await this.activity.log(user.id, 'auth.password_reset', 'User', user.id);
    return { ok: true };
  }

  // ---------- tokens ----------

  /** Refresh tokens are random strings stored hashed and rotated on every use. */
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hmac(refreshToken) },
      include: { user: true },
    });
    if (!row || row.expiresAt < new Date()) throw unauthorized('REFRESH_INVALID', 'common.somethingWrong');
    if (row.user.status === 'SUSPENDED') throw forbidden('ACCOUNT_SUSPENDED', 'errors.accountSuspended');
    const withinGrace =
      row.rotatedAt !== null && Date.now() - row.rotatedAt.getTime() < config.refreshReuseGraceSeconds * 1000;
    if (row.revokedAt && withinGrace) {
      // Another request from the same client already rotated this token moments ago.
      return this.issueTokens(row.user);
    }
    if (row.revokedAt) {
      // A rotated (or logged-out) token was reused later: assume theft and revoke the whole family.
      await this.prisma.refreshToken.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw unauthorized('REFRESH_REUSED', 'common.somethingWrong');
    }
    // If a parallel refresh rotated it first, this matches nothing; that's the grace case, so carry on.
    const now = new Date();
    await this.prisma.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: now, rotatedAt: now },
    });
    return this.issueTokens(row.user);
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hmac(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  private async issueTokens(user: User): Promise<AuthTokens> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { secret: config.jwtAccessSecret, expiresIn: config.accessTokenTtl as never },
    );
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hmac(refreshToken),
        expiresAt: new Date(Date.now() + config.refreshTokenTtlDays * 86_400_000),
      },
    });
    return { accessToken, refreshToken, user: toPublic(user) };
  }
}
