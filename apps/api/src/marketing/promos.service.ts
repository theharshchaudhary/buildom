import { Injectable } from '@nestjs/common';
import type { Prisma, Promo } from '@prisma/client';
import { promoDiscount, type PromoQuote } from '@buildom/shared';
import { badRequest } from '../common/errors';
import { PrismaService } from '../common/prisma.service';

type For = 'BOOKINGS' | 'ORDERS';
type Db = PrismaService | Prisma.TransactionClient;
const LOST = ['REJECTED', 'EXPIRED', 'CANCELLED'] as const;

/** Promo codes and festival discounts. Buildom pays them: the worker or shop still gets the full price. */
@Injectable()
export class PromosService {
  constructor(private readonly prisma: PrismaService) {}

  /** The discount for a code, or the best one that needs no code. Null when there is none; a bad code throws. */
  async quote(userId: string, kind: For, amount: number, code?: string): Promise<PromoQuote | null> {
    if (code) return this.show(await this.byCode(this.prisma, userId, kind, amount, code));
    const best = await this.bestAutomatic(this.prisma, userId, kind, amount);
    return best && this.show(best);
  }

  /**
   * Checks again inside the transaction that creates the booking or order. The promo row is
   * locked, so a code with one use left can't be used by two people at once.
   */
  async take(tx: Prisma.TransactionClient, userId: string, kind: For, amount: number, code?: string): Promise<{ promoId: string; discount: number } | null> {
    const found = code ? await this.byCode(tx, userId, kind, amount, code, true) : await this.bestAutomatic(tx, userId, kind, amount, true);
    return found && { promoId: found.promo.id, discount: found.discount };
  }

  record(tx: Prisma.TransactionClient, userId: string, taken: { promoId: string; discount: number }, target: { bookingId: string } | { orderId: string }) {
    return tx.promoUse.create({ data: { promoId: taken.promoId, userId, amount: taken.discount, ...target } });
  }

  /** The booking or order fell through, so the code can be used again and Buildom owes nothing for it. */
  release(tx: Db, target: { bookingId: string } | { orderId: string }) {
    return tx.promoUse.updateMany({ where: { ...target, paidOutAt: null }, data: { voided: true } });
  }

  private show({ promo, discount }: { promo: Promo; discount: number }): PromoQuote {
    return { code: promo.code, nameEn: promo.nameEn, nameNe: promo.nameNe, discount };
  }

  private async byCode(db: Db, userId: string, kind: For, amount: number, code: string, lock = false) {
    const promo = await this.load(db, { code }, lock);
    if (!promo || !promo.active || (promo.appliesTo !== 'ALL' && promo.appliesTo !== kind)) throw this.no('errors.promoInvalid');
    const problem = await this.problem(db, promo, userId, amount);
    if (problem) throw this.no(problem);
    return { promo, discount: promoDiscount(promo, amount) };
  }

  private async bestAutomatic(db: Db, userId: string, kind: For, amount: number, lock = false) {
    const promos = await db.promo.findMany({ where: { active: true, automatic: true, appliesTo: { in: ['ALL', kind] } } });
    const ranked = promos.map((promo) => ({ promo, discount: promoDiscount(promo, amount) })).filter((p) => p.discount > 0).sort((a, b) => b.discount - a.discount);
    for (const r of ranked) {
      const promo = lock ? await this.load(db, { id: r.promo.id }, true) : r.promo;
      if (promo?.active && !(await this.problem(db, promo, userId, amount))) return { promo, discount: promoDiscount(promo, amount) };
    }
    return null;
  }

  private async load(db: Db, where: { id: string } | { code: string }, lock: boolean) {
    const promo = await db.promo.findUnique({ where });
    if (!promo || !lock) return promo;
    await db.$queryRaw`SELECT "id" FROM "Promo" WHERE "id" = ${promo.id} FOR UPDATE`;
    return db.promo.findUnique({ where: { id: promo.id } });
  }

  private async problem(db: Db, p: Promo, userId: string, amount: number): Promise<string | null> {
    const now = new Date();
    if ((p.startsAt && p.startsAt > now) || (p.endsAt && p.endsAt <= now)) return 'errors.promoEnded';
    if (promoDiscount(p, amount) <= 0) return 'errors.promoMinimum';
    if (p.totalLimit !== null && (await db.promoUse.count({ where: { promoId: p.id, voided: false } })) >= p.totalLimit) return 'errors.promoUsed';
    if (p.perPerson !== null && (await db.promoUse.count({ where: { promoId: p.id, voided: false, userId } })) >= p.perPerson) return 'errors.promoUsed';
    if (p.firstOnly) {
      const before =
        (await db.booking.count({ where: { customerId: userId, status: { notIn: [...LOST] } } })) +
        (await db.materialOrder.count({ where: { buyerId: userId, status: { notIn: ['REJECTED', 'CANCELLED'] } } }));
      if (before) return 'errors.promoFirst';
    }
    return null;
  }

  private no(message: string) {
    return badRequest('PROMO', message, { promoCode: message });
  }
}
