import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useAvatar, useMyShop, useOrders } from '../../lib/queries';
import { useShopOpen } from '../../lib/useOpen';
import { Banners } from '../../ui/Banners';
import { OrderList } from '../../ui/OrderList';
import { Counts, Figure, OpenSwitch, TopPanel } from '../../ui/Panel';
import { ShopNotice } from '../../ui/ShopNotice';
import { Row, Text, colors, spacing } from '../../ui';

/** The supplier's home: what needs an answer, what needs delivering, and the orders. */
export default function SupplierOrders() {
  const { t, npr } = useI18n();
  const all = useOrders().data ?? [];
  const shop = useMyShop().data;
  const { user } = useAuth();
  const avatar = useAvatar();
  const setOpen = useShopOpen();
  const count = (...s: string[]) => String(all.filter((o) => s.includes(o.status)).length);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <OrderList
        forShop
        header={
          <View style={{ gap: spacing.lg }}>
            <TopPanel name={shop?.name || user?.fullName || ''} avatar={avatar} title={shop?.name || t('tabs.orders')} place={shop?.city}>
              {shop?.status === 'APPROVED' ? <OpenSwitch on={shop.isOpen} label={t(shop.isOpen ? 'shop.open' : 'shop.shopClosed')} offHint={t('shop.shopClosedHint')} onChange={setOpen} /> : null}
              <Counts
                items={[
                  { label: t('shop.waiting'), value: count('PLACED'), alert: count('PLACED') !== '0' },
                  { label: t('shop.toDeliver'), value: count('ACCEPTED', 'ON_THE_WAY') },
                  { label: t('shop.sales'), value: npr(all.reduce((s, o) => s + (o.paidAt ? o.total + (o.discount ?? 0) : 0), 0)) },
                ]}
              />
            </TopPanel>
            <Banners />
            {shop?.status === 'APPROVED' ? null : <ShopNotice />}
            {shop?.commissionDue ? (
              <Row>
                <Figure label={t('money.commissionDue')} value={npr(shop.commissionDue)} />
              </Row>
            ) : null}
            {shop?.payoutDue ? (
              <Row>
                <Figure label={t('money.payoutDue')} value={npr(shop.payoutDue)} />
              </Row>
            ) : null}
            {shop?.onHold ? <Text color={colors.textMuted}>{t('online.held', { amount: npr(shop.onHold) })}</Text> : null}
          </View>
        }
      />
    </SafeAreaView>
  );
}
