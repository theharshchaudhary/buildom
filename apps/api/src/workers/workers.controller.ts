import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  portfolioItemSchema,
  providerSearchSchema,
  verificationDocumentSchema,
  workerProfileSchema,
  type ProviderSearchInput,
  type WorkerProfileInput,
} from '@buildom/shared';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService, MAX_UPLOAD_BYTES, StorageService } from '../common/common.module';
import { badRequest, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { dueToWorker } from '../online/refunds';
import { SettingsService } from '../settings/settings.service';
import { WorkersService } from './workers.service';

const MAX_PORTFOLIO_FILES = 6;
const pageSchema = z.object({ page: z.coerce.number().int().min(1).default(1) });

/** Public provider discovery (customer app and website). */
@Controller('providers')
export class ProvidersController {
  constructor(private readonly workers: WorkersService) {}

  @Public()
  @Get()
  search(@Query(zod(providerSearchSchema)) q: ProviderSearchInput) {
    return this.workers.search(q);
  }

  @Public()
  @Get(':id')
  profile(@Param('id') id: string) {
    return this.workers.publicProfile(id);
  }

  @Public()
  @Get(':id/reviews')
  reviews(@Param('id') id: string, @Query(zod(pageSchema)) q: { page: number }) {
    return this.workers.reviews(id, q.page);
  }
}

/** The worker app: own profile, portfolio, verification documents, earnings. */
@Roles('WORKER')
@Controller('worker')
export class WorkerSelfController {
  constructor(
    private readonly workers: WorkersService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly activity: ActivityService,
    private readonly settings: SettingsService,
  ) {}

  @Get('profile')
  profile(@CurrentUser() u: AuthUser) {
    return this.workers.profileFor(u.id);
  }

  @Put('profile')
  update(@CurrentUser() u: AuthUser, @Body(zod(workerProfileSchema)) body: WorkerProfileInput) {
    return this.workers.updateProfile(u.id, body);
  }

  // ---------- portfolio ----------

  @Post('portfolio')
  @UseInterceptors(FilesInterceptor('files', MAX_PORTFOLIO_FILES, { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async addPortfolio(
    @CurrentUser() u: AuthUser,
    @Body(zod(portfolioItemSchema)) body: z.infer<typeof portfolioItemSchema>,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const profile = await this.ownProfile(u.id);
    const mediaKeys: string[] = [];
    for (const f of files) mediaKeys.push((await this.storage.save(f, 'public', 'portfolio')).key);
    return this.prisma.portfolioItem.create({ data: { ...body, mediaKeys, workerId: profile.id } });
  }

  @Delete('portfolio/:id')
  async deletePortfolio(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const profile = await this.ownProfile(u.id);
    const { count } = await this.prisma.portfolioItem.deleteMany({ where: { id, workerId: profile.id } });
    if (!count) throw notFound('Portfolio item');
    return { ok: true };
  }

  // ---------- verification ----------

  /** Identity and skill documents go to private storage; only staff can open them. */
  @Post('documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async uploadDocument(
    @CurrentUser() u: AuthUser,
    @Body(zod(verificationDocumentSchema)) body: z.infer<typeof verificationDocumentSchema>,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const profile = await this.ownProfile(u.id);
    const { key, mimeType } = await this.storage.save(file, 'private', `documents/${profile.id}`, true);
    const doc = await this.prisma.verificationDocument.create({
      data: { workerId: profile.id, type: body.type, fileKey: key, mimeType },
      select: { id: true, type: true, status: true, createdAt: true },
    });
    await this.activity.log(u.id, 'verification.document_uploaded', 'VerificationDocument', doc.id, { type: body.type });
    return doc;
  }

  /** Sends the profile to the verification queue. Needs a pending or accepted ID document. */
  @Post('verification/submit')
  async submitVerification(@CurrentUser() u: AuthUser) {
    const profile = await this.ownProfile(u.id);
    if (profile.verificationStatus === 'PENDING') return { status: 'PENDING' };
    const idDocs = await this.prisma.verificationDocument.count({
      where: {
        workerId: profile.id,
        status: { in: ['PENDING', 'ACCEPTED'] },
        type: { in: ['CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE'] },
      },
    });
    if (!idDocs) throw badRequest('ID_DOCUMENT_REQUIRED');
    const skills = await this.prisma.workerSkill.count({ where: { workerId: profile.id } });
    if (!skills) throw badRequest('PROFILE_INCOMPLETE', 'errors.pickOneSkill');

    await this.prisma.workerProfile.update({ where: { id: profile.id }, data: { verificationStatus: 'PENDING' } });
    await this.activity.log(u.id, 'verification.submitted', 'WorkerProfile', profile.id);
    return { status: 'PENDING' };
  }

  // ---------- earnings ----------

  @Get('earnings')
  async earnings(@CurrentUser() u: AuthUser) {
    const profile = await this.ownProfile(u.id);
    const completed = await this.prisma.booking.findMany({
      where: { workerId: profile.id, status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      select: {
        id: true,
        agreedAmount: true,
        discount: true,
        commissionAmount: true,
        commissionPaidAt: true,
        completedAt: true,
        payments: { where: { status: 'CONFIRMED' }, select: { amount: true } },
        job: { select: { title: true, category: { select: { nameEn: true, nameNe: true } } } },
      },
    });
    const items = completed.map(({ payments, ...b }) => ({ ...b, paidAmount: payments.reduce((s, p) => s + p.amount, 0) }));
    const hold = await this.settings.get('holdOnlineUntilDone');
    const mine = { booking: { workerId: profile.id } };
    const inApp = (where: Prisma.OnlinePaymentWhereInput) => this.prisma.onlinePayment.aggregate({ where, _sum: { amount: true } }).then((r) => r._sum.amount ?? 0);
    const [ready, all, promos] = await Promise.all([
      inApp({ AND: [dueToWorker(hold), mine] }),
      inApp({ AND: [dueToWorker(false), mine] }),
      this.prisma.promoUse.aggregate({ where: { voided: false, paidOutAt: null, booking: { workerId: profile.id, status: 'COMPLETED' } }, _sum: { amount: true } }),
    ]);
    return {
      /** What Buildom owes the worker now, before commission. */
      payoutDue: ready + (promos._sum.amount ?? 0),
      /** Paid in the app for work that is not finished. */
      onHold: all - ready,
      totalEarnings: completed.reduce((s, b) => s + (b.agreedAmount ?? 0), 0),
      received: items.reduce((s, b) => s + b.paidAmount, 0),
      commissionDue: completed.reduce((s, b) => s + (b.commissionPaidAt ? 0 : b.commissionAmount), 0),
      completedJobs: completed.length,
      items,
    };
  }

  private async ownProfile(userId: string) {
    const p = await this.prisma.workerProfile.findUnique({ where: { userId } });
    if (!p) throw notFound('Worker profile');
    return p;
  }
}
