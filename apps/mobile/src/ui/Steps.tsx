import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { Row, Text, colors, radius, spacing } from './index';

/** What happens, in order, on a screen that has nothing to show yet. */
export function Steps({ of }: { of: 'jobs' | 'bookings' }) {
  const { t } = useI18n();
  const steps = ['one', 'two', 'three'].map((k) => ({ title: t(`guest.steps.${of}.${k}`), text: t(`guest.steps.${of}.${k}Text`) }));
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.xl }}>
      <Text variant="h3" style={{ marginBottom: spacing.lg }}>
        {t('guest.how')}
      </Text>
      {steps.map((s, i) => (
        <Row key={s.title} gap={spacing.md} style={{ alignItems: 'stretch' }}>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}>
              <Text variant="label" color={colors.primary}>
                {String(i + 1)}
              </Text>
            </View>
            {i < steps.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: colors.primarySoft }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i < steps.length - 1 ? spacing.lg : 0, paddingTop: 4 }}>
            <Text variant="bodyStrong">{s.title}</Text>
            <Text variant="caption" color={colors.textMuted}>
              {s.text}
            </Text>
          </View>
        </Row>
      ))}
    </View>
  );
}
