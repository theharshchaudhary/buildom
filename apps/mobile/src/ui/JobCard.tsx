import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { JobStatus } from '../lib/types';
import { ServiceIcon } from './ServiceIcon';
import { Badge, Card, Row, Text, colors, radius, spacing } from './index';

export const jobTone: Record<JobStatus, 'accent' | 'info' | 'success' | 'neutral'> = {
  OPEN: 'accent',
  BOOKED: 'info',
  CLOSED: 'success',
  CANCELLED: 'neutral',
};

export interface JobCardData {
  id: string;
  title: string;
  description?: string;
  status?: JobStatus;
  addressText: string | null;
  budgetMin?: number | null;
  budgetMax: number | null;
  createdAt: string;
  category: { nameEn: string; nameNe: string; icon: string };
  quoteCount?: number;
  distanceKm?: number | null;
}

/** A job in a list: the customer's own jobs, or open ones a worker can quote for. */
export function JobCard({ job: j, forWorker }: { job: JobCardData; forWorker?: boolean }) {
  const { t, name, npr } = useI18n();
  const place = [j.distanceKm != null ? t('common.km', { value: j.distanceKm }) : null, j.addressText].filter(Boolean).join(', ');
  return (
    <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })} style={{ gap: spacing.md }}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <ServiceIcon name={j.category.icon} size={24} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3" numberOfLines={1}>
            {j.title}
          </Text>
          <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
            {name(j.category)}
          </Text>
          {place ? (
            <Row gap={4}>
              <Ionicons name="location-outline" size={13} color={colors.accentText} />
              <Text variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
                {place}
              </Text>
            </Row>
          ) : null}
        </View>
      </Row>
      {forWorker && j.description ? (
        <Text numberOfLines={2} color={colors.textMuted}>
          {j.description}
        </Text>
      ) : null}
      <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
        <Row gap={spacing.sm}>
          {j.status && !forWorker ? <Badge label={t(`job.status.${j.status}`)} tone={jobTone[j.status]} /> : null}
          {j.quoteCount ? <Badge label={t('job.quoteCount', { count: j.quoteCount })} tone="info" icon="pricetags" /> : null}
          {forWorker && j.budgetMax ? (
            <View>
              <Text variant="caption" color={colors.textMuted}>
                {t('job.budgetLabel')}
              </Text>
              <Text variant="h3" color={colors.primary}>
                {npr(j.budgetMax)}
              </Text>
            </View>
          ) : null}
        </Row>
        {!forWorker ? (
          j.budgetMax ? (
            <Text variant="h3" color={colors.primary}>
              {npr(j.budgetMax)}
            </Text>
          ) : null
        ) : (
          <View style={{ height: 38, paddingHorizontal: spacing.lg, borderRadius: 19, justifyContent: 'center', backgroundColor: colors.accent, marginLeft: 'auto' }}>
            <Text variant="label" color={colors.onAccent}>
              {t('job.sendQuote')}
            </Text>
          </View>
        )}
      </Row>
    </Card>
  );
}
