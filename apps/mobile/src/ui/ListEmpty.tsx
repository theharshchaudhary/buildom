import { View } from 'react-native';
import type { ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { Button, EmptyState, type IconName } from './index';

interface Query {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

/** What an empty list says: nothing while loading, a retry when it failed, otherwise the empty message and what to do next. */
export function ListEmpty({ query, icon, message, children }: { query: Query; icon: IconName; message: string; children?: ReactNode }) {
  const { t } = useI18n();
  if (query.isLoading) return null;
  if (!query.isError)
    return (
      <View>
        <EmptyState icon={icon} message={message} />
        {children}
      </View>
    );
  const key = query.error instanceof Error && query.error.message === 'common.offline' ? 'common.offline' : 'common.somethingWrong';
  return (
    <View style={{ alignItems: 'center' }}>
      <EmptyState icon="cloud-offline-outline" message={t(key)} />
      <Button title={t('common.retry')} kind="outline" icon="refresh" onPress={() => void query.refetch()} />
    </View>
  );
}
