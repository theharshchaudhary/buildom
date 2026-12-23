import Ionicons from '@expo/vector-icons/Ionicons';
import { PAYMENT_METHODS, paymentSchema, priceChangeSchema, type PaymentMethod } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { BookingDetail } from '../lib/types';
import { useApiForm } from '../lib/useApiForm';
import { Chip } from './Chip';
import { MoneyInput } from './MoneyInput';
import { Badge, Button, Card, ErrorBanner, Row, Text, TextField, colors, radius, spacing } from './index';

const PAYABLE = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'];
const tone = { PENDING: 'warning', CONFIRMED: 'success', REJECTED: 'danger' } as const;

export const paidSoFar = (b: Pick<BookingDetail, 'payments'>) => b.payments.filter((p) => p.status === 'CONFIRMED').reduce((s, p) => s + p.amount, 0);

/** Payments both sides agree on, and price changes the worker asks for. */
export function BookingMoney({ booking: b, iAmWorker }: { booking: BookingDetail; iAmWorker: boolean }) {
  const { t, npr, locale } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState<'pay' | 'price' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // An older server does not send payments.
  if (!b.payments || !PAYABLE.includes(b.status)) return null;

  const saved = (fresh: BookingDetail) => {
    qc.setQueryData(['booking', b.id], fresh);
    void qc.invalidateQueries({ queryKey: ['bookings'] });
    void qc.invalidateQueries({ queryKey: ['earnings'] });
    setOpen(null);
  };
  const run = async (key: string, path: string, body?: object) => {
    setBusy(key);
    setError(null);
    try {
      saved(await api<BookingDetail>('POST', path, body ? { body } : {}));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
      void qc.invalidateQueries({ queryKey: ['booking', b.id] });
    } finally {
      setBusy(null);
    }
  };

  const paid = paidSoFar(b);
  const recorded = paid + b.payments.filter((p) => p.status === 'PENDING').reduce((s, p) => s + p.amount, 0);
  const left = b.agreedAmount === null ? 0 : b.agreedAmount - recorded;
  const canPropose = iAmWorker && (['CONFIRMED', 'IN_PROGRESS'].includes(b.status) || (b.status === 'COMPLETED' && b.agreedAmount === null));

  return (
    <Card style={{ gap: spacing.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="h2">{t('money.title')}</Text>
        {b.agreedAmount !== null && paid >= b.agreedAmount ? <Badge label={t('money.paidFull')} tone="success" icon="checkmark-circle" /> : null}
      </Row>
      <ErrorBanner message={error} />

      {b.agreedAmount === null ? (
        <Text color={colors.textMuted}>{t('money.noPrice')}</Text>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${Math.min(100, (paid / b.agreedAmount) * 100)}%`, backgroundColor: colors.success }} />
          </View>
          <Text>{t('money.paidOf', { paid: npr(paid), total: npr(b.agreedAmount) })}</Text>
        </View>
      )}

      {b.proposedAmount !== null ? (
        <View style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningSoft }}>
          <Text color={colors.warningText}>
            {iAmWorker
              ? t('money.asked', { amount: npr(b.proposedAmount) })
              : b.agreedAmount === null
                ? t('money.wantsFirst', { new: npr(b.proposedAmount) })
                : t('money.wants', { old: npr(b.agreedAmount), new: npr(b.proposedAmount) })}
            {b.proposedReason ? ` “${b.proposedReason}”` : ''}
          </Text>
          {!iAmWorker ? (
            <Row gap={spacing.sm}>
              <Button title={t('money.decline')} kind="outline" style={{ flex: 1 }} loading={busy === 'no'} disabled={!!busy} onPress={() => run('no', `/bookings/${b.id}/price/decline`)} />
              <Button title={t('money.accept', { amount: npr(b.proposedAmount) })} kind="accent" style={{ flex: 1 }} loading={busy === 'yes'} disabled={!!busy} onPress={() => run('yes', `/bookings/${b.id}/price/accept`, { amount: b.proposedAmount })} />
            </Row>
          ) : null}
        </View>
      ) : null}

      {b.payments.map((p) => (
        <View key={p.id} style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{npr(p.amount)}</Text>
              <Text variant="caption" color={colors.textMuted}>
                {[t(`money.methods.${p.method}`), new Date(p.createdAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short' }), p.reference].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Badge label={t(`money.status.${p.status}`)} tone={tone[p.status]} />
          </Row>
          {iAmWorker && p.status === 'PENDING' ? (
            <>
              <Text>{t('money.didYouGet', { amount: npr(p.amount) })}</Text>
              <Row gap={spacing.sm}>
                <Button title={t('money.notReceived')} kind="outline" style={{ flex: 1 }} loading={busy === `no${p.id}`} disabled={!!busy} onPress={() => run(`no${p.id}`, `/payments/${p.id}/reject`)} />
                <Button title={t('money.received')} kind="accent" style={{ flex: 1 }} loading={busy === `ok${p.id}`} disabled={!!busy} onPress={() => run(`ok${p.id}`, `/payments/${p.id}/confirm`)} />
              </Row>
            </>
          ) : null}
        </View>
      ))}

      {open === 'pay' ? <PayForm bookingId={b.id} left={left} onSaved={saved} onCancel={() => setOpen(null)} /> : null}
      {open === 'price' ? <PriceForm bookingId={b.id} onSaved={saved} onCancel={() => setOpen(null)} /> : null}
      {open === null ? (
        <>
          {left > 0 ? <Button title={t(iAmWorker ? 'money.recordWorker' : 'money.record')} kind={b.status === 'COMPLETED' ? 'accent' : 'outline'} icon="cash-outline" onPress={() => setOpen('pay')} /> : null}
          {canPropose && b.proposedAmount === null ? <Button title={t('money.changePrice')} kind="ghost" onPress={() => setOpen('price')} /> : null}
          {paid > 0 ? <Button title={t('money.receipt')} kind="ghost" icon="receipt-outline" onPress={() => router.push({ pathname: '/receipt/[bookingId]', params: { bookingId: b.id } })} /> : null}
        </>
      ) : null}
      {!iAmWorker && left > 0 ? (
        <Row gap={spacing.xs} style={{ alignItems: 'flex-start' }}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
          <Text variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
            {t('money.direct')}
          </Text>
        </Row>
      ) : null}
    </Card>
  );
}

interface FormProps {
  bookingId: string;
  onSaved: (b: BookingDetail) => void;
  onCancel: () => void;
}

function PayForm({ bookingId, left, onSaved, onCancel }: FormProps & { left: number }) {
  const { t } = useI18n();
  const [amount, setAmount] = useState(String(left));
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={formError} />
      <MoneyInput label={t('money.amount')} value={amount} onChange={setAmount} error={fieldErrors.amount} />
      <Text variant="label">{t('money.method')}</Text>
      <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
        {PAYMENT_METHODS.map((m) => (
          <Chip key={m} label={t(`money.methods.${m}`)} selected={m === method} onPress={() => setMethod(m)} />
        ))}
      </Row>
      {method !== 'CASH' ? <TextField label={t('money.reference')} value={reference} onChangeText={setReference} maxLength={80} /> : null}
      <Row gap={spacing.sm}>
        <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={onCancel} />
        <Button
          title={t('money.save')}
          kind="accent"
          style={{ flex: 1 }}
          loading={submitting}
          onPress={() =>
            submit(paymentSchema, { amount: Number(amount), method, reference: (method !== 'CASH' && reference.trim()) || undefined }, async (data) => {
              onSaved(await api<BookingDetail>('POST', `/bookings/${bookingId}/payments`, { body: data }));
            })
          }
        />
      </Row>
    </View>
  );
}

function PriceForm({ bookingId, onSaved, onCancel }: FormProps) {
  const { t } = useI18n();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={formError} />
      <MoneyInput label={t('money.newPrice')} value={amount} onChange={setAmount} error={fieldErrors.amount} />
      <TextField label={t('money.why')} placeholder={t('money.whyPlaceholder')} value={reason} onChangeText={setReason} maxLength={500} />
      <Row gap={spacing.sm}>
        <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={onCancel} />
        <Button
          title={t('money.askCustomer')}
          kind="accent"
          style={{ flex: 1 }}
          loading={submitting}
          onPress={() =>
            submit(priceChangeSchema, { amount: Number(amount), reason: reason.trim() || undefined }, async (data) => {
              onSaved(await api<BookingDetail>('POST', `/bookings/${bookingId}/price`, { body: data }));
            })
          }
        />
      </Row>
    </View>
  );
}
