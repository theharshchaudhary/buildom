import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@prisma/client';
import type { Permission } from '@buildom/shared';

export interface AuthUser {
  id: string;
  role: Role;
  /** From their staff role. Empty for everyone else, and for administrators, who may do everything. */
  permissions?: string[];
}

export const isStaff = (u: AuthUser) => u.role === 'ADMIN' || u.role === 'OPS';
/** Whether a member of staff may do one of these. */
export const may = (u: AuthUser, ...any: Permission[]) => u.role === 'ADMIN' || (u.role === 'OPS' && any.some((p) => u.permissions?.includes(p)));

export const IS_PUBLIC = 'isPublic';
/** Route needs no login. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
/** Route is limited to these roles (ADMIN is not implied; list it). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CAN = 'can';
/** Route is for staff whose role has one of these permissions. Administrators always get in. */
export const Can = (...any: Permission[]) => SetMetadata(CAN, any);

export const NOT_RESTRICTED = 'notRestricted';
/** Starts new business (jobs, quotes, bookings), so restricted accounts can't use it. */
export const NotRestricted = () => SetMetadata(NOT_RESTRICTED, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
