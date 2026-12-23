import { router } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { GuestScreen } from '../../ui/GuestScreen';
import { AccountScreen } from '../../ui/AccountScreen';
import { MenuGroup, MenuRow } from '../../ui/MenuRow';

export default function CustomerAccount() {
  const { t } = useI18n();
  if (!useAuth().user) return <GuestScreen title={t('tabs.profile')} icon="person" message={t('guest.account')} account />;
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
