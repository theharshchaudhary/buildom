import type { Prisma } from '@prisma/client';

/** Real money Buildom still holds. Play money from test mode never counts. */
export const HELD = { status: 'PAID', test: false, paidOutAt: null } satisfies Prisma.OnlinePaymentWhereInput;

/** Money to send back: paid twice, or the booking or order fell through. */
export const refundDue: Prisma.OnlinePaymentWhereInput = {
  ...HELD,
  OR: [{ surplus: true }, { booking: { status: { in: ['CANCELLED', 'REJECTED', 'EXPIRED'] } } }, { order: { status: { in: ['CANCELLED', 'REJECTED'] } } }],
};

/** Money that is due to a worker. With `hold`, only once the job or the paid stage is finished. */
export const dueToWorker = (hold: boolean): Prisma.OnlinePaymentWhereInput => ({
  ...HELD,
  surplus: false,
  ...(hold
    ? { OR: [{ booking: { status: 'COMPLETED' } }, { booking: { status: { in: ['CONFIRMED', 'IN_PROGRESS'] } }, milestone: { doneAt: { not: null } } }] }
    : { booking: { status: { in: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] } } }),
});
export const dueToShop = (hold: boolean): Prisma.OnlinePaymentWhereInput => ({
  ...HELD,
  surplus: false,
  order: { status: hold ? 'DELIVERED' : { in: ['ACCEPTED', 'ON_THE_WAY', 'DELIVERED'] } },
});
