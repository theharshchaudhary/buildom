import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { addressSchema, changePasswordSchema, emailConfirmSchema, emailStartSchema, pushTokenSchema, updateProfileSchema, type AddressInput } from '@buildom/shared';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { MAX_UPLOAD_BYTES, StorageService } from '../common/common.module';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';

const upload = FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } });

/** The logged-in user's own account: profile, addresses, notifications. */
@Controller('me')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  async me(@CurrentUser() u: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: u.id },
      select: {
        id: true,
        phone: true,
        email: true,
        emailVerifiedAt: true,
        emailUpdates: true,
        fullName: true,
        role: true,
        locale: true,
        avatarKey: true,
        createdAt: true,
        staffRole: { select: { name: true, permissions: true } },
        workerProfile: {
          select: { id: true, verificationLevel: true, verificationStatus: true, isAvailable: true },
        },
      },
    });
    const { avatarKey, staffRole, ...rest } = user;
    // What the admin panel shows. Every route checks again.
    const staff = u.role === 'OPS' ? { staffRole: staffRole?.name ?? null, permissions: staffRole?.permissions ?? [] } : {};
    return { ...rest, ...staff, avatarUrl: this.storage.publicUrl(avatarKey) };
  }

  @Patch()
  async update(@CurrentUser() u: AuthUser, @Body(zod(updateProfileSchema)) body: z.infer<typeof updateProfileSchema>) {
    const { email } = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { email: true } });
    const newEmail = body.email !== undefined && body.email !== email;
    try {
      await this.prisma.user.update({ where: { id: u.id }, data: { ...body, ...(newEmail ? { emailVerifiedAt: null } : {}) } });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw conflict('EMAIL_TAKEN', 'errors.emailTaken');
      throw e;
    }
    return this.me(u);
  }

  @Post('email/start')
  @HttpCode(200)
  emailStart(@CurrentUser() u: AuthUser, @Body(zod(emailStartSchema)) body: z.infer<typeof emailStartSchema>) {
    return this.auth.emailStart(u.id, body.email);
  }

  @Post('email/confirm')
  @HttpCode(200)
  async emailConfirm(@CurrentUser() u: AuthUser, @Body(zod(emailConfirmSchema)) body: z.infer<typeof emailConfirmSchema>) {
    await this.auth.emailConfirm(u.id, body.email, body.code);
    return this.me(u);
  }

  /** The app calls this each time it opens. A phone belongs to whoever logged in on it last. */
  @Post('push-token')
  @HttpCode(200)
  async pushToken(@CurrentUser() u: AuthUser, @Body(zod(pushTokenSchema)) { token }: z.infer<typeof pushTokenSchema>) {
    await this.prisma.pushToken.upsert({ where: { token }, create: { token, userId: u.id }, update: { userId: u.id, seenAt: new Date() } });
    return { ok: true };
  }

  @Post('password')
  changePassword(@CurrentUser() u: AuthUser, @Body(zod(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>) {
    return this.auth.changePassword(u.id, body.currentPassword, body.newPassword);
  }

  @Post('avatar')
  @UseInterceptors(upload)
  async avatar(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File) {
    const { key } = await this.storage.save(file, 'public', 'avatars');
    await this.prisma.user.update({ where: { id: u.id }, data: { avatarKey: key } });
    return { avatarUrl: this.storage.publicUrl(key) };
  }

  // ---------- addresses ----------

  @Get('addresses')
  addresses(@CurrentUser() u: AuthUser) {
    return this.prisma.address.findMany({
      where: { userId: u.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  @Post('addresses')
  async addAddress(@CurrentUser() u: AuthUser, @Body(zod(addressSchema)) body: AddressInput) {
    const count = await this.prisma.address.count({ where: { userId: u.id } });
    const isDefault = body.isDefault ?? count === 0;
    return this.prisma.$transaction(async (tx) => {
      if (isDefault) await tx.address.updateMany({ where: { userId: u.id }, data: { isDefault: false } });
      return tx.address.create({ data: { ...body, isDefault, userId: u.id } });
    });
  }

  @Patch('addresses/:id')
  async updateAddress(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(zod(addressSchema)) body: AddressInput,
  ) {
    await this.ownAddress(u.id, id);
    return this.prisma.$transaction(async (tx) => {
      if (body.isDefault) await tx.address.updateMany({ where: { userId: u.id }, data: { isDefault: false } });
      return tx.address.update({ where: { id }, data: body });
    });
  }

  @Delete('addresses/:id')
  async deleteAddress(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.ownAddress(u.id, id);
    await this.prisma.address.delete({ where: { id } });
    return { ok: true };
  }

  private async ownAddress(userId: string, id: string) {
    const a = await this.prisma.address.findFirst({ where: { id, userId }, select: { id: true } });
    if (!a) throw notFound('Address');
  }

  // ---------- notifications ----------

  @Get('notifications')
  notifications(@CurrentUser() u: AuthUser) {
    return this.prisma.notification.findMany({
      where: { userId: u.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Post('notifications/read-all')
  async markAllRead(@CurrentUser() u: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Post('notifications/:id/read')
  async markRead(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: u.id }, data: { readAt: new Date() } });
    return { ok: true };
  }
}
