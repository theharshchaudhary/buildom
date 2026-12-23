import type { OrderStatus } from '@buildom/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { MaterialOrder } from '../lib/types';
import { Badge, Card, Row, Text, colors, spacing } from './index';

const TONE = { PLACED: 'warning', ACCEPTED: 'info', ON_THE_WAY: 'accent', DELIVERED: 'success', REJECTED: 'neutral', CANCELLED: 'neutral' } as const;

export function OrderBadge({ status, forShop }: { status: OrderStatus; forShop?: boolean }) {
  const { t } = useI18n();
  return <Badge label={t(forShop && status === 'PLACED' ? 'shop.statusShop' : `shop.status.${status}`)} tone={TONE[status]} />;
}

const WAY: OrderStatus[] = ['PLACED', 'ACCEPTED', 'ON_THE_WAY', 'DELIVERED'];

export const orderNumber = (id: string) => id.slice(-6).toUpperCase();

export function OrderCard({ order: o, forShop }: { order: MaterialOrder; forShop?: boolean }) {
  const { t, npr, locale } = useI18n();
  const reached = WAY.indexOf(o.status);
  const open = o.status !== 'REJECTED' && o.status !== 'CANCELLED';
  return (
    <Card onPress={() => router.push({ pathname: '/orders/[id]', params: { id: o.id } })} style={{ gap: spacing.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="h3" style={{ flex: 1 }} numberOfLines={1}>
          {forShop ? o.buyer.fullName : o.shop.name}
        </Text>
        <OrderBadge status={o.status} forShop={forShop} />
      </Row>
      {reached >= 0 ? (
        <Row gap={4}>
          {WAY.map((s, i) => (
            <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= reached ? (o.status === 'DELIVERED' ? colors.success : colors.accent) : colors.surfaceMuted }} />
          ))}
        </Row>
      ) : null}
      <View style={{ gap: 2 }}>
        {o.items.slice(0, 3).map((i) => (
          <Row key={i.id} gap={spacing.sm}>
            <Text variant="label" color={colors.primary} style={{ minWidth: 34 }}>
              {i.quantity} ×
            </Text>
            <Text color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
              {i.name}
            </Text>
          </Row>
        ))}
        {o.items.length > 3 ? (
          <Text variant="caption" color={colors.textMuted}>
            + {t('shop.items', { count: o.items.length - 3 })}
          </Text>
        ) : null}
      </View>
      {o.unreadMessages ? <Badge label={t('booking.newMessages', { count: o.unreadMessages })} tone="accent" icon="chatbubble-ellipses" /> : null}
      <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="caption" color={colors.textMuted}>
            {new Date(o.createdAt).toLocaleString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          </Text>
          {open && o.status !== 'PLACED' ? (
            <Text variant="caption" color={o.paidAt ? colors.successText : colors.warningText}>
              {t(o.paidAt ? 'shop.paid' : 'shop.notPaid')}
            </Text>
          ) : null}
        </View>
        <Text variant="h3" color={colors.primary}>
          {npr(o.total)}
        </Text>
      </Row>
    </Card>
  );
}
