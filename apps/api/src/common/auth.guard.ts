import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import type { Permission } from '@buildom/shared';
import { config } from '../config';
import { PrismaService } from './prisma.service';
import { CAN, IS_PUBLIC, NOT_RESTRICTED, ROLES, may, type AuthUser } from './auth.decorators';
import { forbidden, unauthorized } from './errors';

/**
 * Global guard: every route needs a valid access token unless marked @Public().
 * It also enforces @Roles() and @Can() and checks account status on every request, so a
 * suspension takes effect immediately rather than when the token expires.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw unauthorized('NO_TOKEN', 'common.somethingWrong');

    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: config.jwtAccessSecret });
    } catch {
      throw unauthorized('TOKEN_INVALID', 'common.somethingWrong');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, status: true, staffRole: { select: { permissions: true } } },
    });
    if (!user) throw unauthorized('TOKEN_INVALID', 'common.somethingWrong');
    if (user.status === 'SUSPENDED') throw forbidden('ACCOUNT_SUSPENDED', 'errors.accountSuspended');
    if (user.status === 'RESTRICTED' && this.reflector.getAllAndOverride<boolean>(NOT_RESTRICTED, targets)) {
      throw forbidden('ACCOUNT_RESTRICTED', 'errors.accountRestricted');
    }
    const who: AuthUser = { id: user.id, role: user.role, permissions: user.role === 'OPS' ? (user.staffRole?.permissions ?? []) : [] };
    req.user = who;

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(user.role)) throw forbidden();
    const needs = this.reflector.getAllAndOverride<Permission[] | undefined>(CAN, targets);
    if (needs && !may(who, ...needs)) throw forbidden('NO_PERMISSION');
    return true;
  }
}
