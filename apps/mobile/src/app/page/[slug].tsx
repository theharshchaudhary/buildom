import { pageBlocks } from '@buildom/shared';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { ListEmpty } from '../../ui/ListEmpty';
import { Row, Screen, Text, colors, spacing } from '../../ui';

interface Page {
  titleEn: string;
  titleNe: string;
  bodyEn: string;
  bodyNe: string;
}

/** A page staff wrote: terms, privacy, about, or any other. */
export default function PageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const q = useQuery({ queryKey: ['page', slug], queryFn: () => api<Page>('GET', `/pages/${encodeURIComponent(slug)}`, { auth: false }) });
  const ne = locale === 'ne';
  const p = q.data;
  return (
    <Screen edges={['bottom']} style={{ gap: spacing.md }}>
      <Stack.Screen options={{ title: p ? (ne ? p.titleNe : p.titleEn) : '' }} />
      {q.isLoading ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.huge }} /> : null}
      {!p ? (
        <ListEmpty query={q} icon="document-text-outline" message={t('common.pageMissing')} />
      ) : (
        pageBlocks(ne ? p.bodyNe : p.bodyEn).map((b, i) =>
          b.kind === 'heading' ? (
            <Text key={i} variant="h2" color={colors.primary} style={{ marginTop: spacing.sm }}>
              {b.text}
            </Text>
          ) : b.kind === 'bullet' ? (
            <Row key={i} gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
              <Text>•</Text>
              <Text style={{ flex: 1 }} selectable>
                {b.text}
              </Text>
            </Row>
          ) : (
            <Text key={i} selectable>
              {b.text}
            </Text>
          ),
        )
      )}
    </Screen>
  );
}
