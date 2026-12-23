import { Injectable } from '@nestjs/common';
import type { Booking } from '@prisma/client';
import type { BookingActor } from '@buildom/shared';
import { SettingsService } from '../settings/settings.service';

export interface CancellationDecision {
  allowed: boolean;
  /** i18n key explaining a refusal. */
  reason?: string;
}

/**
 * Who may cancel, and until when. The cut-offs are set by staff in the admin
 * panel (Rules). Fees and refunds arrive with payments.
 */
@Injectable()
export class CancellationPolicy {
  constructor(private readonly settings: SettingsService) {}

  async evaluate(booking: Booking, actor: BookingActor, now: Date = new Date()): Promise<CancellationDecision> {
    // Staff can always cancel, and a request nobody accepted yet can always be withdrawn.
    if (actor === 'ADMIN' || booking.status !== 'CONFIRMED' || !booking.scheduledAt) return { allowed: true };
    const cutoffHours = await this.settings.get(
      actor === 'WORKER' ? 'workerCancelCutoffHours' : 'customerCancelCutoffHours',
    );
    if (cutoffHours === 0) return { allowed: true };
    const latest = booking.scheduledAt.getTime() - cutoffHours * 3600_000;
    return now.getTime() <= latest ? { allowed: true } : { allowed: false, reason: 'errors.cancelTooLate' };
  }
}
