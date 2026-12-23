import { router } from 'expo-router';
import { useI18n } from '../../lib/i18n';
import { AccountScreen } from '../../ui/AccountScreen';
import { MenuGroup, MenuRow } from '../../ui/MenuRow';

export default function CustomerAccount() {
  const { t } = useI18n();
  return (
    <AccountScreen>
      <MenuGroup>
        <MenuRow icon="business-outline" label={t('project.title')} onPress={() => router.push('/projects')} />
        <MenuRow icon="cube-outline" label={t('shop.myOrders')} onPress={() => router.push('/orders')} />
        <MenuRow icon="heart-outline" label={t('saved.title')} onPress={() => router.push('/saved')} last />
      </MenuGroup>
    </AccountScreen>
  );
}
