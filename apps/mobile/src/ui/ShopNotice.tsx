import { router } from 'expo-router';
import { useI18n } from '../lib/i18n';
import { useMyShop } from '../lib/queries';
import { Button, Card, Text, colors, spacing } from './index';

/** Why the shop's products are not showing to customers, if they aren't. */
export function ShopNotice() {
  const { t } = useI18n();
  const shop = useMyShop().data;
  if (!shop || (shop.status === 'APPROVED' && shop.isOpen)) return null;
  return (
    <Card style={{ gap: spacing.md, backgroundColor: shop.status === 'REJECTED' ? colors.dangerSoft : colors.accentSoft }}>
      <Text>{shop.status === 'APPROVED' ? t('shop.closed') : t(`shop.review.${shop.status}`)}</Text>
      {shop.statusNote ? <Text variant="bodyStrong">{shop.statusNote}</Text> : null}
      {shop.status !== 'PENDING' ? <Button title={t('shop.profileTitle')} onPress={() => router.push('/shop-profile')} /> : null}
    </Card>
  );
}
