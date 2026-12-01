import { useI18n } from '../../lib/i18n';
import { useWorkerSelf } from '../../lib/queries';
import { AccountScreen } from '../../ui/AccountScreen';
import { Card, Rating, Row, Text, VerificationBadge, colors, spacing } from '../../ui';

export default function WorkerAccount() {
  const { t } = useI18n();
  const self = useWorkerSelf();
  const p = self.data;
  return (
    <AccountScreen>
      {p ? (
        <Card style={{ gap: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text color={colors.textMuted}>{t(`provider.level${p.verificationLevel}`)}</Text>
            <VerificationBadge level={p.verificationLevel} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text color={colors.textMuted}>{t('provider.reviews', { count: p.ratingCount })}</Text>
            <Rating value={p.ratingAvg} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text color={colors.textMuted}>{t('provider.jobsDone', { count: p.jobsCompleted })}</Text>
          </Row>
        </Card>
      ) : null}
    </AccountScreen>
  );
}
