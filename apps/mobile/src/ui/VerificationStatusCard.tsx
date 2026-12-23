import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { WorkerSelf } from '../lib/queries';
import { Card, Row, Text, colors, spacing, type IconName } from './index';

const LOOK: Record<WorkerSelf['verificationStatus'], { icon: IconName; tone: 'primary' | 'warningText' | 'dangerText' | 'successText' }> = {
  NOT_SUBMITTED: { icon: 'document-text-outline', tone: 'primary' },
  PENDING: { icon: 'hourglass-outline', tone: 'warningText' },
  NEEDS_INFO: { icon: 'alert-circle-outline', tone: 'warningText' },
  REJECTED: { icon: 'close-circle-outline', tone: 'dangerText' },
  APPROVED: { icon: 'checkmark-circle-outline', tone: 'successText' },
};

/** Tells a worker where their verification stands. */
export function VerificationStatusCard({ profile }: { profile: WorkerSelf }) {
  const { t } = useI18n();
  const { icon, tone } = LOOK[profile.verificationStatus];
  const note = profile.documents.find((d) => d.reviewNote)?.reviewNote;
  return (
    <Card style={{ gap: spacing.sm, borderLeftWidth: 4, borderLeftColor: colors[tone] }}>
      <Row gap={spacing.sm}>
        <Ionicons name={icon} size={22} color={colors[tone]} />
        <Text variant="h3" color={colors[tone]} style={{ flex: 1 }}>
          {t(`provider.status.${profile.verificationStatus}.title`)}
        </Text>
      </Row>
      <Text color={colors.textMuted}>{t(`provider.status.${profile.verificationStatus}.body`)}</Text>
      {note ? (
        <View style={{ backgroundColor: colors.surfaceMuted, padding: spacing.md, borderRadius: 8 }}>
          <Text variant="caption">{note}</Text>
        </View>
      ) : null}
    </Card>
  );
}
