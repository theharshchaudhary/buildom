import { router } from 'expo-router';
import { useI18n } from '../../lib/i18n';
import { useMyShop } from '../../lib/queries';
import { AccountScreen } from '../../ui/AccountScreen';
import { MenuGroup, MenuRow } from '../../ui/MenuRow';

export default function SupplierAccount() {
  const { t } = useI18n();
  const shop = useMyShop().data;
  return (
    <AccountScreen>
      <MenuGroup title={t('shop.shop')}>
        <MenuRow icon="storefront-outline" label={t('shop.profileTitle')} hint={shop?.status === 'DRAFT' ? undefined : shop?.name} tone={!shop || shop.status === 'APPROVED' ? 'default' : 'attention'} onPress={() => router.push('/shop-profile')} last />
      </MenuGroup>
    </AccountScreen>
  );
}
