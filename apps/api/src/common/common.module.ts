import { Global, Injectable, Logger, Module } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { badRequest } from './errors';
import { PrismaService } from './prisma.service';
import { ChannelsService } from '../channels/channels.service';
import { SettingsService } from '../settings/settings.service';

type Db = PrismaService | Prisma.TransactionClient;

/** Writes the audit trail (NFR-08). Pass `db` to log inside a transaction. */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  log(
    actorId: string | null,
    action: string,
    entityType: string,
    entityId: string,
    meta?: Prisma.InputJsonValue,
    db: Db = this.prisma,
  ) {
    return db.activityLog.create({ data: { actorId, action, entityType, entityId, meta } });
  }
}

/**
 * Notification events. Each is stored as an in-app notification, then goes out
 * by push, SMS or email if staff switched that on (channels.service.ts).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');
  constructor(
    private readonly prisma: PrismaService,
    private readonly channels: ChannelsService,
  ) {}

  async notify(
    userId: string,
    event: string,
    opts: { entityType?: string; entityId?: string; params?: Record<string, string | number> } = {},
  ) {
    await this.prisma.notification.create({
      data: {
        userId,
        event,
        titleKey: `notifications.${event}.title`,
        bodyKey: `notifications.${event}.body`,
        params: opts.params,
        entityType: opts.entityType,
        entityId: opts.entityId,
      },
    });
    this.logger.debug(`${event} -> ${userId}`);
    // Providers can take seconds; the person who caused this should not wait for them.
    void this.channels.deliver(userId, { event, ...opts });
  }
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf'];
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/**
 * File storage. Dev writes to local disk; production should swap in an S3
 * implementation with the same methods.
 * - public: profile photos, portfolio, job photos. Served at /media/<key>.
 * - private: identity documents. Only readable through admin endpoints.
 */
@Injectable()
export class StorageService {
  private readonly root = path.resolve(config.uploadDir);

  async save(
    file: Express.Multer.File | undefined,
    visibility: 'public' | 'private',
    folder: string,
    allowDocuments = false,
  ): Promise<{ key: string; mimeType: string }> {
    if (!file) throw badRequest('FILE_REQUIRED', 'errors.required');
    const allowed = allowDocuments ? DOC_TYPES : IMAGE_TYPES;
    if (!allowed.includes(file.mimetype)) throw badRequest('FILE_TYPE');
    if (file.size > MAX_UPLOAD_BYTES) throw badRequest('FILE_TOO_LARGE');

    const key = `${visibility}/${folder}/${randomUUID()}.${EXT[file.mimetype]}`;
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, file.buffer);
    return { key, mimeType: file.mimetype };
  }

  read(key: string) {
    return readFile(this.resolve(key));
  }

  /** URL path for a public key; private keys never get one. */
  publicUrl(key: string | null | undefined): string | null {
    return key?.startsWith('public/') ? `/media/${key.slice('public/'.length)}` : null;
  }

  resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw badRequest('BAD_KEY');
    return full;
  }
}

@Global()
@Module({
  providers: [PrismaService, ActivityService, NotificationsService, StorageService, SettingsService, ChannelsService],
  exports: [PrismaService, ActivityService, NotificationsService, StorageService, SettingsService, ChannelsService],
})
export class CommonModule {}
