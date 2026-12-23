import Ionicons from '@expo/vector-icons/Ionicons';
import type { BookingStatus } from '@buildom/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { Booking } from '../lib/types';
import { ServiceIcon } from './ServiceIcon';
import { Badge, Card, Row, Text, colors, radius, spacing } from './index';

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

/** The day it is on, like a page of a wall calendar. */
export function DateTile({ at, onDark = false }: { at: string; onDark?: boolean }) {
  const { locale } = useI18n();
  const d = new Date(at);
  const say = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', o);
  return (
    <View style={{ width: 52, borderRadius: radius.md, overflow: 'hidden', backgroundColor: onDark ? colors.surface : colors.primarySoft, alignItems: 'center' }}>
      <View style={{ alignSelf: 'stretch', alignItems: 'center', backgroundColor: onDark ? colors.accent : colors.primary }}>
        <Text variant="caption" color={colors.onPrimary} numberOfLines={1}>
          {say({ month: 'short' })}
        </Text>
      </View>
      <Text variant="h2" color={colors.primary}>
        {say({ day: 'numeric' })}
      </Text>
    </View>
  );
}

export function BookingCard({ booking: b, viewer }: { booking: Booking; viewer: 'CUSTOMER' | 'WORKER' }) {
  const { t, name, npr, locale } = useI18n();
  const other = viewer === 'CUSTOMER' ? b.worker.user.fullName : b.customer.fullName;
  const time = b.scheduledAt ? new Date(b.scheduledAt).toLocaleTimeString(locale === 'ne' ? 'ne-NP' : 'en-GB', { hour: 'numeric', minute: '2-digit' }) : null;
  return (
    <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} style={{ gap: spacing.md }}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        {b.scheduledAt ? (
          <DateTile at={b.scheduledAt} />
        ) : (
          <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <ServiceIcon name={b.job.category.icon} size={24} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3" numberOfLines={1}>
            {b.job.title}
          </Text>
          <Row gap={4}>
            <Ionicons name="person-outline" size={13} color={colors.accentText} />
            <Text variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
              {other}
            </Text>
          </Row>
          <Row gap={4}>
            <Ionicons name={time ? 'time-outline' : 'construct-outline'} size={13} color={colors.accentText} />
            <Text variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
              {[time, name(b.job.category)].filter(Boolean).join(', ')}
            </Text>
          </Row>
        </View>
      </Row>
      <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
        <Row gap={spacing.xs} style={{ flexShrink: 1, flexWrap: 'wrap' }}>
          <Badge label={t(viewer === 'WORKER' && b.status === 'REQUESTED' ? 'booking.needsAnswer' : `booking.status.${b.status}`)} tone={statusTone[b.status]} />
          {b.isEmergency ? <Badge label={t('pay.emergencyBadge')} tone="danger" icon="flash" /> : null}
          {b.unreadMessages ? <Badge label={t('booking.newMessages', { count: b.unreadMessages })} tone="accent" icon="chatbubble-ellipses" /> : null}
        </Row>
        {b.agreedAmount ? (
          <Text variant="h3" color={colors.primary}>
            {npr(b.agreedAmount)}
          </Text>
        ) : null}
      </Row>
    </Card>
  );
}
