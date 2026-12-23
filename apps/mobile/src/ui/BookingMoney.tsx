import Ionicons from '@expo/vector-icons/Ionicons';
import { milestonePlanSchema, paymentSchema, priceChangeSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { api, ApiError } from '../lib/api';
import { useContent } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { useList } from '../lib/lists';
import { useOnlinePayment, type OnlinePaymentFlow } from '../lib/online';
import type { BookingDetail, Milestone, Refund } from '../lib/types';
import { useApiForm } from '../lib/useApiForm';
import { Chip } from './Chip';
import { MoneyInput } from './MoneyInput';
import { PayOnlineButtons, PayOnlineStatus } from './PayOnline';
import { Badge, Button, Card, ErrorBanner, Row, Text, TextField, colors, radius, spacing } from './index';

const PAYABLE = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'];
const tone = { PENDING: 'warning', CONFIRMED: 'success', REJECTED: 'danger' } as const;

export const paidSoFar = (b: Pick<BookingDetail, 'payments'>) => b.payments.filter((p) => p.status === 'CONFIRMED').reduce((s, p) => s + p.amount, 0);

/** Payments both sides agree on, paying in stages, and price changes the worker asks for. */
export function BookingMoney({ booking: b, iAmWorker }: { booking: BookingDetail; iAmWorker: boolean }) {
  const { t, npr, locale } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState<{ what: 'pay'; stage?: Milestone } | { what: 'price' | 'plan' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { gateways, milestoneMinAmount } = useContent();
  const methods = useList('PAYMENT_METHOD');
  const online = useOnlinePayment(b.id, () => {
    setOpen(null);
    void qc.invalidateQueries({ queryKey: ['booking', b.id] });
    void qc.invalidateQueries({ queryKey: ['bookings'] });
  });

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
  const discount = b.discount ?? 0;
  /** What the customer pays in all. Buildom pays the discount. */
  const payable = b.agreedAmount === null ? null : b.agreedAmount - discount;
  const left = payable === null ? 0 : payable - recorded;
  const stages = b.milestones ?? [];
  const planned = b.planStatus === 'ACTIVE';
  const canPlan = iAmWorker && !planned && ['CONFIRMED', 'IN_PROGRESS'].includes(b.status) && (b.agreedAmount ?? 0) >= milestoneMinAmount && left > 1;
  const payTitle = t(iAmWorker ? 'money.recordWorker' : gateways.length ? 'online.pay' : 'money.record');
  const canPropose = iAmWorker && (['CONFIRMED', 'IN_PROGRESS'].includes(b.status) || (b.status === 'COMPLETED' && b.agreedAmount === null));

  return (
    <Card style={{ gap: spacing.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="h2">{t('money.title')}</Text>
        {payable !== null && paid >= payable ? <Badge label={t('money.paidFull')} tone="success" icon="checkmark-circle" /> : null}
      </Row>
      <ErrorBanner message={error} />

      {payable === null ? (
        <Text color={colors.textMuted}>{t('money.noPrice')}</Text>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${Math.min(100, (paid / payable) * 100)}%`, backgroundColor: colors.success }} />
          </View>
          <Text>{t('money.paidOf', { paid: npr(paid), total: npr(payable) })}</Text>
          {discount ? (
            <Text variant="caption" color={colors.successText}>
              {iAmWorker ? t('promo.covered', { amount: npr(discount) }) : `${t('money.total')} ${npr(b.agreedAmount!)} · ${t('promo.discount')} − ${npr(discount)}`}
            </Text>
          ) : null}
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

      {!iAmWorker ? <PayOnlineStatus flow={online} /> : null}

      {stages.length ? (
        <View style={{ gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
          <Text variant="h3">{t('plan.title')}</Text>
          {!planned ? <Text color={colors.textMuted}>{t(iAmWorker ? 'plan.waiting' : 'plan.asked')}</Text> : null}
          {stages.map((m, i) => (
            <Stage key={m.id} number={i + 1} stage={m}>
              {planned && open === null ? (
                <>
                  {iAmWorker && !m.doneAt && ['CONFIRMED', 'IN_PROGRESS'].includes(b.status) ? (
                    <Button title={t('plan.markDone')} kind="outline" icon="checkmark" loading={busy === m.id} disabled={!!busy && busy !== m.id} onPress={() => run(m.id, `/milestones/${m.id}/done`)} />
                  ) : null}
                  {m.recorded < m.amount && !online.pending ? (
                    <Button title={iAmWorker ? payTitle : t('plan.payStage')} kind={!iAmWorker && m.doneAt ? 'accent' : 'outline'} icon="cash-outline" onPress={() => setOpen({ what: 'pay', stage: m })} />
                  ) : null}
                </>
              ) : null}
              {open?.what === 'pay' && open.stage?.id === m.id && !online.pending ? <PayForm bookingId={b.id} stageId={m.id} left={m.amount - m.recorded} flow={iAmWorker ? null : online} onSaved={saved} onCancel={() => setOpen(null)} /> : null}
            </Stage>
          ))}
          {b.planStatus === 'PROPOSED' && !iAmWorker ? (
            <Row gap={spacing.sm}>
              <Button title={t('plan.decline')} kind="outline" style={{ flex: 1 }} loading={busy === 'planNo'} disabled={!!busy} onPress={() => run('planNo', `/bookings/${b.id}/plan/decline`, { stages: stages.map((m) => m.id) })} />
              <Button title={t('plan.accept')} kind="accent" style={{ flex: 1 }} loading={busy === 'planYes'} disabled={!!busy} onPress={() => run('planYes', `/bookings/${b.id}/plan/accept`, { stages: stages.map((m) => m.id) })} />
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
                {[p.online ? t('online.viaApp', { name: methods.label(p.method) }) : methods.label(p.method), stages.find((m) => m.id === p.milestoneId)?.title, new Date(p.createdAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short' }), p.reference].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {p.refund ? <RefundBadge refund={p.refund} /> : <Badge label={t(`money.status.${p.status}`)} tone={tone[p.status]} />}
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

      {(b.surplus ?? []).map((p) => (
        <View key={p.id} style={{ gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="bodyStrong">{`${npr(p.amount)} · ${methods.label(p.method)}`}</Text>
            {p.refund ? <RefundBadge refund={p.refund} /> : null}
          </Row>
          <Text variant="caption" color={colors.textMuted}>
            {t('online.twice')}
          </Text>
        </View>
      ))}

      {open?.what === 'pay' && !open.stage && !online.pending ? <PayForm bookingId={b.id} left={left} flow={iAmWorker ? null : online} onSaved={saved} onCancel={() => setOpen(null)} /> : null}
      {open?.what === 'price' ? <PriceForm bookingId={b.id} onSaved={saved} onCancel={() => setOpen(null)} /> : null}
      {open?.what === 'plan' ? <PlanForm bookingId={b.id} total={left} before={stages} onSaved={saved} onCancel={() => setOpen(null)} /> : null}
      {open === null ? (
        <>
          {left > 0 && !planned && !online.pending ? <Button title={payTitle} kind={b.planStatus !== 'PROPOSED' && (b.status === 'COMPLETED' || (!iAmWorker && gateways.length > 0)) ? 'accent' : 'outline'} icon="cash-outline" onPress={() => setOpen({ what: 'pay' })} /> : null}
          {canPlan ? <Button title={t('plan.suggest')} kind="outline" icon="list-outline" onPress={() => setOpen({ what: 'plan' })} /> : null}
          {canPropose && b.proposedAmount === null ? <Button title={t('money.changePrice')} kind="ghost" onPress={() => setOpen({ what: 'price' })} /> : null}
          {paid > 0 ? <Button title={t('money.receipt')} kind="ghost" icon="receipt-outline" onPress={() => router.push({ pathname: '/receipt/[bookingId]', params: { bookingId: b.id } })} /> : null}
        </>
      ) : null}
      {!iAmWorker && left > 0 ? (
        <Row gap={spacing.xs} style={{ alignItems: 'flex-start' }}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
          <Text variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
            {t(gateways.length ? 'online.note' : 'money.direct')}
          </Text>
        </Row>
      ) : null}
    </Card>
  );
}

function RefundBadge({ refund }: { refund: NonNullable<Refund> }) {
  const { t } = useI18n();
  return <Badge label={t(refund === 'DONE' ? 'online.refundDone' : 'online.refundDue')} tone={refund === 'DONE' ? 'neutral' : 'warning'} />;
}

function Stage({ number, stage: m, children }: { number: number; stage: Milestone; children?: ReactNode }) {
  const { t, npr } = useI18n();
  const paid = m.paid >= m.amount;
  return (
    <View style={{ gap: spacing.sm }}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: paid ? colors.success : colors.primarySoft }}>
          {paid ? (
            <Ionicons name="checkmark" size={16} color="#fff" />
          ) : (
            <Text variant="label" color={colors.primary}>
              {String(number)}
            </Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyStrong">{m.title}</Text>
          {paid ? <Badge label={t('plan.paid')} tone="success" /> : m.recorded >= m.amount ? <Badge label={t('money.status.PENDING')} tone="warning" /> : m.doneAt ? <Badge label={t('plan.done')} tone="accent" /> : null}
        </View>
        <Text variant="bodyStrong">{npr(m.amount)}</Text>
      </Row>
      {children}
    </View>
  );
}

interface FormProps {
  bookingId: string;
  onSaved: (b: BookingDetail) => void;
  onCancel: () => void;
}

/** `flow` is set for the customer, who can also pay in the app. */
function PayForm({ bookingId, stageId, left, flow, onSaved, onCancel }: FormProps & { stageId?: string; left: number; flow: OnlinePaymentFlow | null }) {
  const { t } = useI18n();
  const { gateways } = useContent();
  const methods = useList('PAYMENT_METHOD').choices();
  const inApp = flow !== null && gateways.length > 0;
  const [byHand, setByHand] = useState(!inApp);
  const [amount, setAmount] = useState(String(left));
  const [method, setMethod] = useState(methods[0]?.key ?? 'CASH');
  const [reference, setReference] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const wrongStage = fieldErrors.milestoneId;
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={formError ?? wrongStage} />
      <MoneyInput label={t('money.amount')} value={amount} onChange={setAmount} error={fieldErrors.amount} />
      {!byHand && flow ? (
        <>
          <PayOnlineButtons flow={flow} input={{ bookingId, milestoneId: stageId, amount: Number(amount) }} amount={Number(amount)} />
          <Button title={t('online.paidOther')} kind="outline" onPress={() => setByHand(true)} />
          <Button title={t('common.cancel')} kind="ghost" onPress={onCancel} />
        </>
      ) : (
        <>
          <Text variant="label">{t('money.method')}</Text>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {methods.map((m) => (
              <Chip key={m.key} icon={m.icon} label={m.label} selected={m.key === method} onPress={() => setMethod(m.key)} />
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
                submit(paymentSchema, { amount: Number(amount), method, milestoneId: stageId, reference: (method !== 'CASH' && reference.trim()) || undefined }, async (data) => {
                  onSaved(await api<BookingDetail>('POST', `/bookings/${bookingId}/payments`, { body: data }));
                })
              }
            />
          </Row>
        </>
      )}
    </View>
  );
}

const MAX_STAGES = 12;

/** The worker splits what is left to pay into stages for the customer to agree to. */
function PlanForm({ bookingId, total, before, onSaved, onCancel }: FormProps & { total: number; before: Milestone[] }) {
  const { t, npr } = useI18n();
  const [rows, setRows] = useState(before.length ? before.map((m) => ({ title: m.title, amount: String(m.amount) })) : [{ title: '', amount: '' }, { title: '', amount: '' }]);
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const split = rows.reduce((s, r) => s + Number(r.amount), 0);
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <View style={{ gap: spacing.md }}>
      <Text color={colors.textMuted}>{t('plan.intro', { total: npr(total) })}</Text>
      {rows.map((r, i) => (
        <View key={i} style={{ gap: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label">{t('plan.stageName', { number: i + 1 })}</Text>
            {rows.length > 2 ? (
              <Pressable onPress={() => setRows((all) => all.filter((_, k) => k !== i))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`${t('plan.removeStage')} ${i + 1}`}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </Row>
          <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 3 }}>
              <TextField accessibilityLabel={t('plan.stageName', { number: i + 1 })} placeholder={t('plan.namePlaceholder')} value={r.title} onChangeText={(title) => set(i, { title })} maxLength={80} error={fieldErrors[`stages.${i}.title`]} />
            </View>
            <View style={{ flex: 2 }}>
              <TextField prefix="Rs." accessibilityLabel={t('money.amount')} value={r.amount} onChangeText={(v) => set(i, { amount: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={9} error={fieldErrors[`stages.${i}.amount`]} />
            </View>
          </Row>
        </View>
      ))}
      {rows.length < MAX_STAGES ? <Button title={t('plan.addStage')} kind="ghost" icon="add" onPress={() => setRows((all) => [...all, { title: '', amount: split < total ? String(total - split) : '' }])} /> : null}
      {split !== total ? <Text color={colors.warningText}>{split < total ? t('plan.left', { amount: npr(total - split) }) : t('plan.over', { amount: npr(split - total) })}</Text> : null}
      <ErrorBanner message={formError ?? fieldErrors.stages} />
      <Row gap={spacing.sm}>
        <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={onCancel} />
        <Button
          title={t('plan.send')}
          kind="accent"
          style={{ flex: 1 }}
          loading={submitting}
          disabled={split !== total}
          onPress={() =>
            submit(milestonePlanSchema, { stages: rows.map((r) => ({ title: r.title, amount: Number(r.amount) })) }, async (data) => {
              onSaved(await api<BookingDetail>('POST', `/bookings/${bookingId}/plan`, { body: data }));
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
