import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { setWaiting } from '../lib/guest';
import { useI18n } from '../lib/i18n';
import { LanguageToggle } from './LanguageToggle';
import { MenuGroup, MenuRow } from './MenuRow';
import { Button, Row, Screen, Text, colors, radius, spacing, type IconName } from './index';

/** A tab that is empty until someone signs in: says what will be here. */
export function GuestScreen({ title, icon, message, account = false }: { title: string; icon: IconName; message: string; account?: boolean }) {
  const { t } = useI18n();
  const open = (href: '/signup' | '/login') => {
    setWaiting(null);
    router.push(href);
  };
  return (
    <Screen edges={['top']}>
      <Text variant="h1" color={colors.primary}>
        {title}
      </Text>
      <View style={{ backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.lg }}>
        <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={22} color={colors.onAccent} />
          </View>
          <Text variant="h3" color={colors.textOnDark} style={{ flex: 1 }}>
            {message}
          </Text>
        </Row>
        <Row gap={spacing.md}>
          <Button title={t('guest.create')} kind="accent" style={{ flex: 1, paddingHorizontal: spacing.sm }} onPress={() => open('/signup')} />
          <Button title={t('auth.login')} kind="outline" style={{ flex: 1, paddingHorizontal: spacing.sm }} onPress={() => open('/login')} />
        </Row>
      </View>
      {account ? (
        <>
          <MenuGroup title={t('guest.earn')}>
            <MenuRow icon="hammer-outline" label={t('auth.roleWorker')} hint={t('auth.roleWorkerHint')} onPress={() => router.push({ pathname: '/signup', params: { role: 'WORKER' } })} />
            <MenuRow icon="storefront-outline" label={t('auth.roleSupplier')} hint={t('auth.roleSupplierHint')} onPress={() => router.push({ pathname: '/signup', params: { role: 'SUPPLIER' } })} last />
          </MenuGroup>
          <MenuGroup>
            <MenuRow icon="help-buoy-outline" label={t('support.title')} onPress={() => router.push('/support')} />
            <MenuRow icon="language-outline" label={t('common.language')} right={<LanguageToggle />} last />
          </MenuGroup>
        </>
      ) : null}
    </Screen>
  );
}
