import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * API errors carry a stable `code` plus an i18n `message` key from
 * packages/shared/src/i18n, so clients can show the right language.
 * Response body: { error: { code, message, fields? } }
 */
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, fields?: Record<string, string>) {
    super({ error: { code, message, ...(fields ? { fields } : {}) } }, status);
  }
}

const GENERIC = 'common.somethingWrong';

export const badRequest = (code: string, message = GENERIC, fields?: Record<string, string>) =>
  new AppError(HttpStatus.BAD_REQUEST, code, message, fields);
export const unauthorized = (code = 'UNAUTHORIZED', message = 'errors.badCredentials') =>
  new AppError(HttpStatus.UNAUTHORIZED, code, message);
export const forbidden = (code = 'FORBIDDEN', message = GENERIC) =>
  new AppError(HttpStatus.FORBIDDEN, code, message);
export const notFound = (what: string) => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found`);
export const conflict = (code: string, message = GENERIC) => new AppError(HttpStatus.CONFLICT, code, message);
/** An outside provider let us down. */
export const unavailable = (code: string, message = GENERIC) => new AppError(HttpStatus.SERVICE_UNAVAILABLE, code, message);
export const tooMany = (code: string, message: string) =>
  new AppError(HttpStatus.TOO_MANY_REQUESTS, code, message);
