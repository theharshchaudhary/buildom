import Ionicons from '@expo/vector-icons/Ionicons';
import type { BookingStatus } from '@buildom/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { Booking } from '../lib/types';
import { Badge, Card, Row, Text, colors, radius, spacing, type IconName } from './index';

export const statusTone: Record<BookingStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent'> = {
  REQUESTED: 'warning',
  CONFIRMED: 'info',
  IN_PROGRESS: 'accent',
  COMPLETED: 'success',
  REJECTED: 'danger',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
  DISPUTED: 'danger',
};

export function BookingCard({ booking: b, viewer }: { booking: Booking; viewer: 'CUSTOMER' | 'WORKER' }) {
  const { t, name, npr, locale } = useI18n();
  const other = viewer === 'CUSTOMER' ? b.worker.user.fullName : b.customer.fullName;
  const when = b.scheduledAt
    ? new Date(b.scheduledAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short' })
    : null;
  return (
    <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={b.job.category.icon as IconName} size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3" numberOfLines={1}>
            {b.job.title}
          </Text>
          <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
            {name(b.job.category)} · {other}
            {when ? ` · ${when}` : ''}
          </Text>
          <Row style={{ justifyContent: 'space-between', marginTop: spacing.xs }}>
            <Row gap={spacing.xs} style={{ flexShrink: 1, flexWrap: 'wrap' }}>
              <Badge label={t(`booking.status.${b.status}`)} tone={statusTone[b.status]} />
              {b.isEmergency ? <Badge label={t('pay.emergencyBadge')} tone="danger" icon="flash" /> : null}
              {b.unreadMessages ? <Badge label={t('booking.newMessages', { count: b.unreadMessages })} tone="accent" icon="chatbubble-ellipses" /> : null}
            </Row>
            {b.agreedAmount ? (
              <Text variant="label" color={colors.primary}>
                {npr(b.agreedAmount)}
              </Text>
            ) : null}
          </Row>
        </View>
      </Row>
    </Card>
  );
}
