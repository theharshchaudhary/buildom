import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { Button, Logo, Screen, Text, colors } from '../ui';

/** Sends people to the right part of the app for their role. */
export default function Index() {
  const { user, guest, signOut } = useAuth();
  const { t } = useI18n();

  if (!user) return <Redirect href={guest ? '/customer/home' : '/welcome'} />;
  if (user.role === 'CUSTOMER') return <Redirect href="/customer/home" />;
  if (user.role === 'WORKER') return <Redirect href="/worker/jobs" />;
  if (user.role === 'SUPPLIER') return <Redirect href="/supplier/orders" />;

  // Admin and operations staff use the web dashboard.
  return (
    <Screen style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Logo size={96} />
      <Text variant="h2" style={{ textAlign: 'center' }}>
        {t('auth.staffTitle')}
      </Text>
      <Text color={colors.textMuted} style={{ textAlign: 'center' }}>
        {t('auth.staffHint')}
      </Text>
      <Button title={t('auth.logout')} kind="outline" onPress={signOut} />
    </Screen>
  );
}
