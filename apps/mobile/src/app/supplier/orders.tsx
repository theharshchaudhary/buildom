import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../../lib/i18n';
import { useMyShop, useOrders } from '../../lib/queries';
import { NotificationBell } from '../../ui/NotificationBell';
import { OrderList } from '../../ui/OrderList';
import { ShopNotice } from '../../ui/ShopNotice';
import { Card, Row, Text, colors, spacing } from '../../ui';

/** The supplier's home: what needs an answer, what needs delivering, and the orders. */
export default function SupplierOrders() {
  const { t, npr } = useI18n();
  const all = useOrders().data ?? [];
  const due = useMyShop().data?.commissionDue;
  const count = (...s: string[]) => String(all.filter((o) => s.includes(o.status)).length);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <OrderList
        forShop
        header={
          <View style={{ gap: spacing.lg }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="h1" color={colors.primary}>
                {t('tabs.orders')}
              </Text>
              <NotificationBell />
            </Row>
            <ShopNotice />
            <Row gap={spacing.md} style={{ alignItems: 'stretch' }}>
              <Figure label={t('shop.waiting')} value={count('PLACED')} />
              <Figure label={t('shop.toDeliver')} value={count('ACCEPTED', 'ON_THE_WAY')} />
            </Row>
            <Row gap={spacing.md} style={{ alignItems: 'stretch' }}>
              <Figure label={t('shop.sales')} value={npr(all.reduce((s, o) => s + (o.paidAt ? o.total : 0), 0))} />
              {due ? <Figure label={t('money.commissionDue')} value={npr(due)} /> : null}
            </Row>
          </View>
        }
      />
    </SafeAreaView>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1 }}>
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
      <Text variant="h2" color={colors.primary}>
        {value}
      </Text>
    </Card>
  );
}
