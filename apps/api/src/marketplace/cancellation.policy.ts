import { Injectable } from '@nestjs/common';
import type { Booking } from '@prisma/client';
import type { BookingActor } from '@buildom/shared';

export interface CancellationDecision {
  allowed: boolean;
  /** i18n key explaining a refusal. */
  reason?: string;
  /** Fee in NPR, once a policy defines one. */
  fee?: number;
}

/**
 * The cancellation, refund and no-show policy is not decided yet.
 * Every cancellation the state machine permits is allowed for free for now.
 * When the business rules land (cut-off windows, fees, no-show handling),
 * they go here. BookingsService already calls this before every CANCEL.
 */
@Injectable()
export class CancellationPolicy {
  evaluate(_booking: Booking, _actor: BookingActor, _now: Date = new Date()): CancellationDecision {
    return { allowed: true, fee: 0 };
  }
}
