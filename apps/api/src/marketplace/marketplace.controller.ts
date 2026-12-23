import { Body, Controller, Get, Param, Post, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  BookingAction,
  bookingActionSchema,
  createJobSchema,
  createQuoteSchema,
  directBookingSchema,
  priceChangeSchema,
  promoCodeField,
  reviewSchema,
  type CreateJobInput,
  type CreateQuoteInput,
  type DirectBookingInput,
  type PriceChangeInput,
  type ReviewInput,
} from '@buildom/shared';
import { z } from 'zod';
import { CurrentUser, NotRestricted, Roles, type AuthUser } from '../common/auth.decorators';
import { MAX_UPLOAD_BYTES } from '../common/common.module';
import { zod } from '../common/zod.pipe';
import { BookingsService } from './bookings.service';
import { JobsService } from './jobs.service';

// Admin-only actions go through AdminController.
const participantActionSchema = z.enum([
  BookingAction.ACCEPT,
  BookingAction.REJECT,
  BookingAction.START,
  BookingAction.COMPLETE,
  BookingAction.CANCEL,
  BookingAction.DISPUTE,
]);
// Older app versions send no body.
const acceptQuoteSchema = z.object({ amount: z.number().int().optional(), promoCode: promoCodeField.optional() }).optional();
const scopeSchema = z.object({ scope: z.enum(['active', 'past', 'all']).default('all') });

@Controller()
export class MarketplaceController {
  constructor(
    private readonly jobs: JobsService,
    private readonly bookings: BookingsService,
  ) {}

  // ---------- jobs (customer) ----------

  @Roles('CUSTOMER')
  @NotRestricted()
  @Post('jobs')
  createJob(@CurrentUser() u: AuthUser, @Body(zod(createJobSchema)) body: CreateJobInput) {
    return this.jobs.create(u.id, body);
  }

  @Roles('CUSTOMER')
  @Post('jobs/:id/attachments')
  @UseInterceptors(FilesInterceptor('files', 6, { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  attach(@CurrentUser() u: AuthUser, @Param('id') id: string, @UploadedFiles() files: Express.Multer.File[] = []) {
    return this.jobs.addAttachments(id, u.id, files);
  }

  @Roles('CUSTOMER')
  @Get('jobs/mine')
  myJobs(@CurrentUser() u: AuthUser) {
    return this.jobs.mine(u.id);
  }

  @Get('jobs/:id')
  job(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.jobs.get(id, u);
  }

  @Roles('CUSTOMER')
  @Post('jobs/:id/cancel')
  cancelJob(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.jobs.cancel(id, u.id);
  }

  @Roles('CUSTOMER')
  @Get('jobs/:id/quotes')
  quotes(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.jobs.quotesForJob(id, u.id);
  }

  /** Accepting a quote creates a booking request the provider must approve. */
  @Roles('CUSTOMER')
  @NotRestricted()
  @Post('quotes/:id/accept')
  acceptQuote(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(acceptQuoteSchema)) body: z.infer<typeof acceptQuoteSchema>) {
    return this.bookings.fromQuote(u.id, id, body?.amount, body?.promoCode);
  }

  @Roles('CUSTOMER')
  @NotRestricted()
  @Post('quotes/:id/counter')
  counterQuote(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(priceChangeSchema)) body: PriceChangeInput) {
    return this.jobs.counterQuote(id, u.id, body.amount);
  }

  @Roles('WORKER')
  @Post('quotes/:id/price')
  reviseQuote(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(priceChangeSchema)) body: PriceChangeInput) {
    return this.jobs.reviseQuote(id, u.id, body.amount);
  }

  @Roles('WORKER')
  @Post('quotes/:id/counter/decline')
  declineCounter(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.jobs.declineCounter(id, u.id);
  }

  // ---------- jobs (worker) ----------

  @Roles('WORKER')
  @Get('worker/jobs/feed')
  feed(@CurrentUser() u: AuthUser) {
    return this.jobs.feed(u.id);
  }

  @Roles('WORKER')
  @NotRestricted()
  @Post('jobs/:id/quotes')
  quote(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(createQuoteSchema)) body: CreateQuoteInput) {
    return this.jobs.submitQuote(id, u.id, body);
  }

  @Roles('WORKER')
  @Get('worker/quotes')
  myQuotes(@CurrentUser() u: AuthUser) {
    return this.jobs.myQuotes(u.id);
  }

  @Roles('WORKER')
  @Post('quotes/:id/withdraw')
  withdraw(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.jobs.withdrawQuote(id, u.id);
  }

  // ---------- bookings ----------

  @Roles('CUSTOMER')
  @NotRestricted()
  @Post('bookings/direct')
  direct(@CurrentUser() u: AuthUser, @Body(zod(directBookingSchema)) body: DirectBookingInput) {
    return this.bookings.direct(u.id, body);
  }

  @Roles('CUSTOMER', 'WORKER')
  @Get('bookings')
  list(@CurrentUser() u: AuthUser, @Query(zod(scopeSchema)) q: z.infer<typeof scopeSchema>) {
    return this.bookings.list(u, q.scope);
  }

  @Get('bookings/:id')
  get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.bookings.get(id, u);
  }

  @Roles('CUSTOMER', 'WORKER')
  @Post('bookings/:id/actions/:action')
  act(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Param('action', zod(participantActionSchema)) action: z.infer<typeof participantActionSchema>,
    @Body(zod(bookingActionSchema)) body: z.infer<typeof bookingActionSchema>,
  ) {
    return this.bookings.act(id, action, u, body.reason);
  }

  @Roles('CUSTOMER')
  @Post('bookings/:id/review')
  review(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(reviewSchema)) body: ReviewInput) {
    return this.bookings.review(id, u.id, body);
  }
}
