import { Stack } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../../lib/i18n';
import { OrderList } from '../../ui/OrderList';
import { colors } from '../../ui';

/** Materials this person has ordered. */
export default function MyOrders() {
  const { t } = useI18n();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('shop.myOrders') }} />
      <OrderList />
    </View>
  );
}
