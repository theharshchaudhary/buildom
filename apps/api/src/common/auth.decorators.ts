import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@prisma/client';

export interface AuthUser {
  id: string;
  role: Role;
}

export const IS_PUBLIC = 'isPublic';
/** Route needs no login. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
/** Route is limited to these roles (ADMIN is not implied; list it). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const NOT_RESTRICTED = 'notRestricted';
/** Starts new business (jobs, quotes, bookings), so restricted accounts can't use it. */
export const NotRestricted = () => SetMetadata(NOT_RESTRICTED, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
