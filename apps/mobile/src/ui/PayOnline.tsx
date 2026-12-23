import { Linking, View } from 'react-native';
import { useState } from 'react';
import type { PayOnlineInput } from '@buildom/shared';
import { ApiError } from '../lib/api';
import { useContent } from '../lib/content';
import { useI18n } from '../lib/i18n';
import type { OnlinePaymentFlow } from '../lib/online';
import { Button, ErrorBanner, Text, colors, radius, spacing } from './index';

/** One button for each way to pay in the app. Shows nothing when staff have none switched on. */
export function PayOnlineButtons({ flow, input, amount }: { flow: OnlinePaymentFlow; input: Omit<PayOnlineInput, 'gateway'>; amount: number }) {
  const { t } = useI18n();
  const { gateways } = useContent();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!gateways.length) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <ErrorBanner message={error} />
      {gateways.map((g) => (
        <Button
          key={g.key}
          title={t('online.payWith', { name: g.label })}
          kind="accent"
          icon="phone-portrait-outline"
          loading={busy === g.key}
          disabled={!!busy && busy !== g.key}
          onPress={async () => {
            if (amount < g.minAmount) return setError('errors.amountTooSmall');
            setBusy(g.key);
            setError(null);
            try {
              await flow.start({ ...input, gateway: g.key }, g.label);
            } catch (e) {
              setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
            } finally {
              setBusy(null);
            }
          }}
        />
      ))}
      {gateways.some((g) => g.test) ? (
        <Text variant="caption" color={colors.warningText}>
          {t('online.test')}
        </Text>
      ) : null}
    </View>
  );
}

/** Waiting for eSewa or Khalti, or how it ended. */
export function PayOnlineStatus({ flow }: { flow: OnlinePaymentFlow }) {
  const { t } = useI18n();
  const box = { gap: spacing.md, padding: spacing.md, borderRadius: radius.md };
  if (flow.pending) {
    const { name, url } = flow.pending;
    return (
      <View style={{ ...box, backgroundColor: colors.primarySoft }}>
        <Text>{t('online.waiting', { name })}</Text>
        <Button title={t('online.checkAgain')} icon="refresh" onPress={() => void flow.check()} />
        <Button title={t('online.openAgain', { name })} kind="outline" onPress={() => void Linking.openURL(url).catch(() => {})} />
        <Button title={t('common.cancel')} kind="ghost" onPress={flow.forget} />
      </View>
    );
  }
  if (!flow.result) return null;
  const paid = flow.result === 'paid';
  return (
    <View style={{ ...box, backgroundColor: paid ? colors.successSoft : colors.dangerSoft }}>
      <Text color={paid ? colors.successText : colors.dangerText}>{t(paid ? 'online.paid' : 'online.failed')}</Text>
    </View>
  );
}
