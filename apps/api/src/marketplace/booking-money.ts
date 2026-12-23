import type { Prisma } from '@prisma/client';
import { badRequest, conflict } from '../common/errors';

export const PAYABLE_BOOKING = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'];

/**
 * Loads a booking's money and locks the booking, so two payments or price changes
 * can't be checked against the same old total.
 */
export async function lockBooking(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${id} FOR UPDATE`;
  const b = await tx.booking.findUnique({
    where: { id },
    include: {
      worker: { select: { userId: true } },
      payments: { where: { status: { not: 'REJECTED' } } },
      milestones: { orderBy: { sortOrder: 'asc' } },
      promoUse: { include: { promo: true } },
    },
  });
  if (!b) return null;
  const recordedFor = (milestoneId: string | null) => b.payments.filter((p) => p.milestoneId === milestoneId).reduce((s, p) => s + p.amount, 0);
  const recorded = b.payments.reduce((s, p) => s + p.amount, 0);
  return {
    ...b,
    /** Paid, or waiting for the worker to confirm. */
    recorded,
    recordedFor,
    /** What the customer pays in all. */
    payable: b.agreedAmount === null ? null : b.agreedAmount - b.discount,
    /** Throws unless this much can still be paid, for that stage when paying in stages. */
    check(amount: number, milestoneId?: string) {
      if (!PAYABLE_BOOKING.includes(b.status)) throw conflict('BOOKING_NOT_PAYABLE');
      if (b.agreedAmount === null) throw conflict('NO_PRICE', 'errors.noPrice');
      if (recorded + amount > b.agreedAmount - b.discount) throw badRequest('OVERPAID', 'errors.overpaid');
      if (b.planStatus === 'ACTIVE') {
        const stage = b.milestones.find((m) => m.id === milestoneId);
        if (!stage) throw badRequest('PICK_STAGE', 'errors.pickStage', { milestoneId: 'errors.pickStage' });
        if (recordedFor(stage.id) + amount > stage.amount) throw badRequest('OVERPAID', 'errors.overpaid');
      } else if (milestoneId) throw conflict('PLAN_CHANGED', 'errors.planChanged');
    },
  };
}
