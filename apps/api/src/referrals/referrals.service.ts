import { Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { NotificationsService } from '../common/common.module';
import { badRequest } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';

/** No 0/O or 1/I/L, since people read codes out over the phone. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Invitation codes and the reward for a friend's first finished job or order. */
@Injectable()
export class ReferralsService {
  private readonly logger = new Logger('Referrals');
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  async codeFor(userId: string): Promise<string> {
    for (let i = 0; i < 10; i++) {
      const { referralCode } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { referralCode: true } });
      if (referralCode) return referralCode;
      const code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      // A code already in use fails the unique check; go round again with another.
      await this.prisma.user.updateMany({ where: { id: userId, referralCode: null }, data: { referralCode: code } }).catch(() => {});
    }
    throw new Error('Could not make an invitation code');
  }

  async findReferrer(code: string): Promise<string> {
    const user = await this.prisma.user.findFirst({ where: { referralCode: code, status: 'ACTIVE' }, select: { id: true } });
    if (!user) throw badRequest('REFERRAL_INVALID', 'errors.referralInvalid', { referralCode: 'errors.referralInvalid' });
    return user.id;
  }

  async joined(referrerId: string, friendName: string) {
    await this.notifications.notify(referrerId, 'referral.joined', { entityType: 'Referral', entityId: referrerId, params: { name: friendName.split(' ')[0] } });
  }

  /**
   * Two people finished a job or order together. If it was the first for someone who was
   * invited, their inviter earns the reward. Work done with the inviter does not count,
   * or two people could make up a job just for the reward.
   */
  async finished(a: string, b: string) {
    try {
      const reward = await this.settings.get('referralReward');
      for (const [friendId, otherId] of [[a, b], [b, a]]) {
        const r = await this.prisma.referral.findUnique({ where: { friendId }, include: { friend: { select: { fullName: true } } } });
        if (!r || r.status !== 'JOINED' || r.referrerId === otherId) continue;
        const { count } = await this.prisma.referral.updateMany({ where: { id: r.id, status: 'JOINED' }, data: { status: 'EARNED', reward, earnedAt: new Date() } });
        if (count && reward) {
          await this.notifications.notify(r.referrerId, 'referral.earned', { entityType: 'Referral', entityId: r.id, params: { name: r.friend.fullName.split(' ')[0], amount: reward } });
        }
      }
    } catch (e) {
      // The job itself is done and saved; a problem here must not look like it failed.
      this.logger.error(`Could not update referrals: ${(e as Error).message}`);
    }
  }
}
