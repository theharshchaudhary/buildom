import { BookingStatus } from './enums';

/**
 * The booking state machine, shared so clients show only the actions the API
 * will accept.
 *
 * Every booking needs the provider's approval: it starts in REQUESTED, and
 * only the provider can move it to CONFIRMED.
 *
 * Cancellation *rules* (fees, cut-off windows, no-shows) are not decided yet.
 * This file only says who may cancel and from which states. The policy hook
 * lives in the API (CancellationPolicy), so rules can be added there later
 * without touching this machine.
 */

export type BookingActor = 'CUSTOMER' | 'WORKER' | 'ADMIN' | 'SYSTEM';

export const BookingAction = {
  ACCEPT: 'ACCEPT',
  REJECT: 'REJECT',
  START: 'START',
  COMPLETE: 'COMPLETE',
  CANCEL: 'CANCEL',
  EXPIRE: 'EXPIRE',
  DISPUTE: 'DISPUTE',
  RESOLVE_COMPLETED: 'RESOLVE_COMPLETED',
  RESOLVE_CANCELLED: 'RESOLVE_CANCELLED',
} as const;
export type BookingAction = (typeof BookingAction)[keyof typeof BookingAction];

interface Transition {
  from: readonly BookingStatus[];
  to: BookingStatus;
  actors: readonly BookingActor[];
}

const S = BookingStatus;

export const BOOKING_TRANSITIONS: Record<BookingAction, Transition> = {
  ACCEPT: { from: [S.REQUESTED], to: S.CONFIRMED, actors: ['WORKER'] },
  REJECT: { from: [S.REQUESTED], to: S.REJECTED, actors: ['WORKER'] },
  START: { from: [S.CONFIRMED], to: S.IN_PROGRESS, actors: ['WORKER'] },
  COMPLETE: { from: [S.IN_PROGRESS], to: S.COMPLETED, actors: ['WORKER'] },
  CANCEL: {
    from: [S.REQUESTED, S.CONFIRMED],
    to: S.CANCELLED,
    actors: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  EXPIRE: { from: [S.REQUESTED], to: S.EXPIRED, actors: ['SYSTEM'] },
  DISPUTE: {
    from: [S.CONFIRMED, S.IN_PROGRESS, S.COMPLETED],
    to: S.DISPUTED,
    actors: ['CUSTOMER', 'WORKER'],
  },
  RESOLVE_COMPLETED: { from: [S.DISPUTED], to: S.COMPLETED, actors: ['ADMIN'] },
  RESOLVE_CANCELLED: { from: [S.DISPUTED], to: S.CANCELLED, actors: ['ADMIN'] },
};

export const TERMINAL_BOOKING_STATUSES: readonly BookingStatus[] = [
  S.REJECTED,
  S.EXPIRED,
  S.CANCELLED,
];

/** Statuses during which the booking holds the provider's time. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = [
  S.REQUESTED,
  S.CONFIRMED,
  S.IN_PROGRESS,
];

export function canTransition(
  status: BookingStatus,
  action: BookingAction,
  actor: BookingActor,
): boolean {
  const t = BOOKING_TRANSITIONS[action];
  return t.from.includes(status) && t.actors.includes(actor);
}

/** The status `action` leads to, or null if it is not allowed. */
export function nextStatus(
  status: BookingStatus,
  action: BookingAction,
  actor: BookingActor,
): BookingStatus | null {
  return canTransition(status, action, actor) ? BOOKING_TRANSITIONS[action].to : null;
}

/** Actions `actor` may take on a booking in `status`. For showing buttons. */
export function availableActions(status: BookingStatus, actor: BookingActor): BookingAction[] {
  return (Object.keys(BOOKING_TRANSITIONS) as BookingAction[]).filter((a) =>
    canTransition(status, a, actor),
  );
}

/** How long a provider has to approve a booking request before it expires. */
export const DEFAULT_PROVIDER_RESPONSE_HOURS = 24;
