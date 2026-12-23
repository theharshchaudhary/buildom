import { Stack, router } from 'expo-router';
import { useI18n } from '../lib/i18n';
import { Button, EmptyState, Screen } from '../ui';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <Screen edges={['bottom']} style={{ justifyContent: 'center' }}>
      <Stack.Screen options={{ title: '' }} />
      <EmptyState icon="compass-outline" message={t('common.pageMissing')} />
      <Button title={t('common.goHome')} onPress={() => router.replace('/')} />
    </Screen>
  );
}
