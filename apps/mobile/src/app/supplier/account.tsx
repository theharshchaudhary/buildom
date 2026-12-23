import { router } from 'expo-router';
import { useI18n } from '../../lib/i18n';
import { useMyShop } from '../../lib/queries';
import { AccountScreen } from '../../ui/AccountScreen';
import { MenuGroup, MenuRow } from '../../ui/MenuRow';

export default function SupplierAccount() {
  const { t } = useI18n();
  const shop = useMyShop().data;
  return (
    <AccountScreen
      counts={
        shop
          ? [
              { label: t('worker.rating'), value: shop.ratingCount ? (shop.ratingAvg ?? 0).toFixed(1) : t('worker.noRating') },
              { label: t('tabs.products'), value: String(shop.products.length) },
            ]
          : undefined
      }
    >
      <MenuGroup title={t('shop.shop')}>
        <MenuRow icon="storefront-outline" label={t('shop.profileTitle')} hint={shop?.status === 'DRAFT' ? undefined : shop?.name} tone={!shop || shop.status === 'APPROVED' ? 'default' : 'attention'} onPress={() => router.push('/shop-profile')} last={!shop?.ratingCount} />
        {shop?.ratingCount ? <MenuRow icon="star-outline" label={t('shop.reviews')} hint={`${shop.ratingAvg?.toFixed(1)} (${shop.ratingCount})`} onPress={() => router.push({ pathname: '/shop-reviews/[id]', params: { id: shop.id } })} last /> : null}
      </MenuGroup>
    </AccountScreen>
  );
}
