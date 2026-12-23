import { router } from 'expo-router';
import { View } from 'react-native';
import { mediaUrl } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { ProviderCard } from '../lib/types';
import { Avatar, Card, Rating, Row, Text, VerificationBadge, colors, spacing } from './index';

export function ProviderCardView({ p, compact = false }: { p: ProviderCard; compact?: boolean }) {
  const { t, name, npr } = useI18n();
  const trade = p.categories.map(name).join(', ');
  return (
    <Card onPress={() => router.push({ pathname: '/provider/[id]', params: { id: p.id } })} style={compact ? { width: 220 } : undefined}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <Avatar uri={mediaUrl(p.avatarUrl)} name={p.companyName ?? p.fullName} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3" numberOfLines={1}>
            {p.companyName ?? p.fullName}
          </Text>
          <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
            {p.providerType && p.providerType !== 'INDIVIDUAL' ? `${t(`provider.type.${p.providerType}`)} · ` : ''}
            {trade}
          </Text>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap', marginTop: 2 }}>
            <Rating value={p.ratingAvg} count={p.ratingCount} />
            <VerificationBadge level={p.verificationLevel} />
          </Row>
        </View>
      </Row>
      <Row style={{ justifyContent: 'space-between', marginTop: spacing.md }}>
        <Text variant="caption" color={colors.textMuted}>
          {t('common.years', { count: p.experienceYears })}
          {p.distanceKm !== null ? ` · ${t('common.km', { value: p.distanceKm })}` : ''}
          {' · '}
          {t('provider.jobsDone', { count: p.jobsCompleted })}
        </Text>
        {p.hourlyRate ? (
          <Text variant="label" color={colors.primary}>
            {npr(p.hourlyRate)}
            {t('common.perHour')}
          </Text>
        ) : null}
      </Row>
    </Card>
  );
}
