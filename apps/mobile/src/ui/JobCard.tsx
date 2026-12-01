import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { JobStatus } from '../lib/types';
import { Badge, Card, Row, Text, colors, radius, spacing, type IconName } from './index';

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

/** A job in a list: the customer's own jobs, or a worker's job feed. */
export function JobCard({ job: j, showDescription }: { job: JobCardData; showDescription?: boolean }) {
  const { t, name, npr } = useI18n();
  const meta = [name(j.category), j.addressText, j.distanceKm != null ? t('common.km', { value: j.distanceKm }) : null].filter(Boolean).join(' · ');
  return (
    <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })} style={{ gap: spacing.sm }}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={j.category.icon as IconName} size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3" numberOfLines={1}>
            {j.title}
          </Text>
          <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </Row>
      {showDescription && j.description ? (
        <Text numberOfLines={2} color={colors.textMuted}>
          {j.description}
        </Text>
      ) : null}
      <Row style={{ justifyContent: 'space-between' }}>
        {j.status ? <Badge label={t(`job.status.${j.status}`)} tone={jobTone[j.status]} /> : <View />}
        <Row gap={spacing.md}>
          {j.quoteCount ? (
            <Text variant="label" color={colors.accentText}>
              {t('job.quoteCount', { count: j.quoteCount })}
            </Text>
          ) : null}
          {j.budgetMax ? (
            <Text variant="label" color={colors.primary}>
              {npr(j.budgetMax)}
            </Text>
          ) : null}
        </Row>
      </Row>
    </Card>
  );
}
