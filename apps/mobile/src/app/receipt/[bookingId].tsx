import { Stack, useLocalSearchParams } from 'expo-router';
import { Share, View } from 'react-native';
import { useI18n } from '../../lib/i18n';
import { useList } from '../../lib/lists';
import { useBooking } from '../../lib/queries';
import { paidSoFar } from '../../ui/BookingMoney';
import { ListEmpty } from '../../ui/ListEmpty';
import { Button, Card, Logo, Row, Screen, Text, colors, spacing } from '../../ui';

/** What was paid on a booking, confirmed by the worker. Can be shared as text. */
export default function Receipt() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { t, npr, name, locale } = useI18n();
  const q = useBooking(bookingId);
  const methods = useList('PAYMENT_METHOD');
  const b = q.data;
  const title = <Stack.Screen options={{ title: t('money.receipt') }} />;
  if (!b?.payments) return (<>{title}<ListEmpty query={q} icon="receipt-outline" message={t('common.somethingWrong')} /></>);

  const day = (d: string) => new Date(d).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const payments = b.payments.filter((p) => p.status === 'CONFIRMED');
  const paid = paidSoFar(b);
  const discount = b.discount ?? 0;
  const total = b.agreedAmount ?? paid;
  const rows: [string, string][] = [
    [t('money.receiptNo'), b.id.slice(-8).toUpperCase()],
    [t('money.date'), day(b.completedAt ?? b.createdAt)],
    [t('booking.yourCustomer'), b.customer.fullName],
    [t('booking.youAreBooking'), b.worker.user.fullName],
    [t('job.category'), name(b.job.category)],
    [t('booking.whereLabel'), b.job.addressText ?? '—'],
  ];
  const money: [string, string][] = [
    ...payments.map((p): [string, string] => [`${day(p.createdAt)}, ${p.online ? t('online.viaApp', { name: methods.label(p.method) }) : methods.label(p.method)}`, npr(p.amount)]),
    [t('money.total'), npr(total)],
    ...(discount ? [[t('promo.discount'), `− ${npr(discount)}`] as [string, string]] : []),
    [t('money.paid'), npr(paid)],
    [t('money.balance'), npr(total - discount - paid)],
  ];
  const share = () =>
    Share.share({ message: [t('common.appName'), b.job.title, ...[...rows, ...money].map(([k, v]) => `${k}: ${v}`), '', t('money.receiptNote')].join('\n') }).catch(() => {});

  return (
    <Screen edges={['bottom']}>
      {title}
      <Card style={{ gap: spacing.lg }}>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Logo size={72} />
          <Text variant="h2" style={{ textAlign: 'center' }}>
            {b.job.title}
          </Text>
        </View>
        <Lines rows={rows} />
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }} />
        <Lines rows={money} strong />
        <Text variant="caption" color={colors.textMuted}>
          {t('money.receiptNote')}
        </Text>
      </Card>
      <Button title={t('money.share')} kind="accent" icon="share-social-outline" onPress={share} />
    </Screen>
  );
}

function Lines({ rows, strong }: { rows: [string, string][]; strong?: boolean }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {rows.map(([k, v], i) => (
        <Row key={i} gap={spacing.md} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Text color={colors.textMuted}>{k}</Text>
          <Text variant={strong ? 'bodyStrong' : 'body'} style={{ flexShrink: 1, textAlign: 'right' }}>
            {v}
          </Text>
        </Row>
      ))}
    </View>
  );
}
