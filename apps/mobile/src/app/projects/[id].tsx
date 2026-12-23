import Ionicons from '@expo/vector-icons/Ionicons';
import { EXPENSE_KINDS, projectExpenseSchema, projectItemSchema, projectStageSchema, type ExpenseKind } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { api, ApiError } from '../../lib/api';
import { confirm } from '../../lib/confirm';
import { goBack } from '../../lib/goBack';
import { useI18n } from '../../lib/i18n';
import { useList } from '../../lib/lists';
import { useProject } from '../../lib/queries';
import type { ProjectDetail } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { Chip } from '../../ui/Chip';
import { JobCard } from '../../ui/JobCard';
import { ListEmpty } from '../../ui/ListEmpty';
import { MoneyInput } from '../../ui/MoneyInput';
import { OrderBadge } from '../../ui/OrderCard';
import { ProgressBar } from '../../ui/ProgressBar';
import { Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../../ui';

const STATUSES = ['PLANNING', 'ACTIVE', 'DONE'] as const;
type Save = (method: string, path: string, body?: object) => Promise<void>;

/** One project: money, stages, estimate, spending and jobs. */
export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, npr, locale } = useI18n();
  const types = useList('PROJECT_TYPE');
  const qc = useQueryClient();
  const q = useProject(id);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<'stage' | 'item' | 'expense' | null>(null);

  const p = q.data;
  if (!p) {
    return (
      <>
        <Stack.Screen options={{ title: t('project.title') }} />
        {q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="business-outline" message={t('common.somethingWrong')} />}
      </>
    );
  }

  /** Every change returns the whole project, so totals are always the server's. */
  const save: Save = async (method, path, body) => {
    const fresh = await api<ProjectDetail>(method, `/projects/${p.id}${path}`, body ? { body } : {});
    qc.setQueryData(['project', p.id], fresh);
    void qc.invalidateQueries({ queryKey: ['projects'] });
  };
  const run = async (method: string, path: string, body?: object) => {
    setError(null);
    try {
      await save(method, path, body);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    }
  };
  const remove = async (path: string, what: string) => {
    if (await confirm(t('project.removeTitle'), what, t('common.delete'), t('common.cancel'))) await run('DELETE', path);
  };
  const removeProject = async () => {
    if (!(await confirm(t('project.deleteProject'), t('project.deleteHint'), t('common.delete'), t('common.cancel')))) return;
    try {
      await api('DELETE', `/projects/${p.id}`);
      await qc.invalidateQueries({ queryKey: ['projects'] });
      goBack();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    }
  };
  const stageLabel = (s: { name: string; nameNe?: string | null }) => (locale === 'ne' && s.nameNe) || s.name;
  const day = (d: string) => new Date(d).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short' });
  const limit = p.budget ?? p.estimate;
  const over = limit > 0 && p.spent > limit;
  const close = () => setOpen(null);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: p.name }} />
      <ErrorBanner message={error} />

      <Card style={{ gap: spacing.md }}>
        <Text color={colors.textMuted}>{[types.label(p.type), p.areaSqft ? t('project.sqft', { count: p.areaSqft.toLocaleString('en-IN') }) : null, p.addressText].filter(Boolean).join(' · ')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {STATUSES.map((s) => (
            <Chip key={s} label={t(`project.status.${s}`)} selected={p.status === s} onPress={() => run('PATCH', '', { status: s })} />
          ))}
        </Row>
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption" color={colors.textMuted}>
            {t('project.spent')}
          </Text>
          <Text variant="h1" color={over ? colors.dangerText : colors.primary}>
            {npr(p.spent)}
          </Text>
          {limit ? <ProgressBar value={p.spent} of={limit} color={over ? colors.danger : colors.success} /> : null}
          {over ? <Text color={colors.dangerText}>{t('project.over', { amount: npr(p.spent - limit) })}</Text> : null}
        </View>
        <Row gap={spacing.lg}>
          <Figure label={t('project.budget')} value={p.budget ? npr(p.budget) : '—'} />
          <Figure label={t('project.estimate')} value={p.estimate ? npr(p.estimate) : '—'} />
        </Row>
      </Card>

      <Section title={t('project.stages')} open={open === 'stage'} onAdd={() => setOpen('stage')} addLabel={t('project.addStage')}>
        {open === 'stage' ? <StageForm save={save} close={close} /> : null}
        {p.stages.map((s) => (
          <Row key={s.id} style={{ justifyContent: 'space-between' }}>
            <Pressable
              onPress={() => run('PATCH', `/stages/${s.id}`, { done: !s.done })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: s.done }}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 }}
            >
              <Ionicons name={s.done ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={s.done ? colors.success : colors.borderStrong} />
              <Text style={{ flex: 1 }} color={s.done ? colors.textMuted : colors.text}>
                {stageLabel(s)}
              </Text>
            </Pressable>
            <Remove onPress={() => remove(`/stages/${s.id}`, stageLabel(s))} />
          </Row>
        ))}
      </Section>

      <Section title={t('project.estimate')} open={open === 'item'} onAdd={() => setOpen('item')} addLabel={t('project.addItem')}>
        {open === 'item' ? <ItemForm save={save} close={close} /> : null}
        {p.items.length === 0 && open !== 'item' ? <Text color={colors.textMuted}>{t('project.noItems')}</Text> : null}
        {p.items.map((i) => (
          <Line key={i.id} title={i.name} note={`${i.quantity.toLocaleString('en-IN')} ${i.unit} × ${npr(i.rate)}`} amount={npr(Math.round(i.quantity * i.rate))} onRemove={() => remove(`/items/${i.id}`, i.name)} />
        ))}
      </Section>

      <Section title={t('project.spending')} open={open === 'expense'} onAdd={() => setOpen('expense')} addLabel={t('project.addExpense')}>
        {open === 'expense' ? <ExpenseForm save={save} close={close} /> : null}
        {p.paidToWorkers ? <Line title={t('project.paidWorkers')} note={t('project.paidWorkersHint')} amount={npr(p.paidToWorkers)} /> : null}
        {(p.orders ?? []).filter((o) => o.paidAt).map((o) => (
          <Line key={o.id} title={o.shop.name} note={`${t('project.kind.MATERIAL')} · ${day(o.createdAt)}`} amount={npr(o.total)} />
        ))}
        {p.expenses.length === 0 && !p.paidToWorkers && !p.paidForMaterials && open !== 'expense' ? <Text color={colors.textMuted}>{t('project.noExpenses')}</Text> : null}
        {p.expenses.map((e) => (
          <Line key={e.id} title={e.title} note={`${t(`project.kind.${e.kind}`)} · ${day(e.spentAt)}`} amount={npr(e.amount)} onRemove={() => remove(`/expenses/${e.id}`, e.title)} />
        ))}
      </Section>

      <View style={{ gap: spacing.md }}>
        <Text variant="h2">{t('project.jobs')}</Text>
        <Button title={t('project.postJob')} kind="outline" icon="megaphone-outline" onPress={() => router.push({ pathname: '/post-job', params: { projectId: p.id, address: p.addressText ?? '' } })} />
        {p.jobs.map((j) => (
          <JobCard key={j.id} job={j} />
        ))}
      </View>

      <View style={{ gap: spacing.md }}>
        <Text variant="h2">{t('project.materials')}</Text>
        <Button title={t('project.buyMaterials')} kind="outline" icon="cube-outline" onPress={() => router.push({ pathname: '/materials', params: { projectId: p.id } })} />
        {(p.orders ?? []).map((o) => (
          <Card key={o.id} onPress={() => router.push({ pathname: '/orders/[id]', params: { id: o.id } })}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Text variant="bodyStrong">{o.shop.name}</Text>
                <OrderBadge status={o.status} />
              </View>
              <Text variant="bodyStrong">{npr(o.total)}</Text>
            </Row>
          </Card>
        ))}
      </View>

      <Button title={t('project.deleteProject')} kind="ghost" onPress={removeProject} />
    </Screen>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
      <Text variant="h3">{value}</Text>
    </View>
  );
}

function Section({ title, addLabel, onAdd, open, children }: { title: string; addLabel: string; onAdd: () => void; open: boolean; children: ReactNode }) {
  return (
    <Card style={{ gap: spacing.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="h2">{title}</Text>
        {!open ? <Button title={addLabel} kind="ghost" icon="add" onPress={onAdd} /> : null}
      </Row>
      {children}
    </Card>
  );
}

function Remove({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.delete')} style={{ padding: spacing.xs }}>
      <Ionicons name="close" size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

function Line({ title, note, amount, onRemove }: { title: string; note: string; amount: string; onRemove?: () => void }) {
  return (
    <Row gap={spacing.sm}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" color={colors.textMuted}>
          {note}
        </Text>
      </View>
      <Text variant="bodyStrong">{amount}</Text>
      {onRemove ? <Remove onPress={onRemove} /> : null}
    </Row>
  );
}

function FormButtons({ busy, onSave, close }: { busy: boolean; onSave: () => void; close: () => void }) {
  const { t } = useI18n();
  return (
    <Row gap={spacing.sm}>
      <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={close} />
      <Button title={t('common.save')} style={{ flex: 1 }} loading={busy} onPress={onSave} />
    </Row>
  );
}

function KindChips({ value, onChange }: { value: ExpenseKind; onChange: (k: ExpenseKind) => void }) {
  const { t } = useI18n();
  return (
    <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
      {EXPENSE_KINDS.map((k) => (
        <Chip key={k} label={t(`project.kind.${k}`)} selected={value === k} onPress={() => onChange(k)} />
      ))}
    </Row>
  );
}

function StageForm({ save, close }: { save: Save; close: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const f = useApiForm();
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={f.formError} />
      <TextField label={t('project.stageName')} value={name} onChangeText={setName} maxLength={120} error={f.fieldErrors.name} />
      <FormButtons
        busy={f.submitting}
        close={close}
        onSave={() =>
          f.submit(projectStageSchema.pick({ name: true }), { name }, async (d) => {
            await save('POST', '/stages', d);
            close();
          })
        }
      />
    </View>
  );
}

function ItemForm({ save, close }: { save: Save; close: () => void }) {
  const { t } = useI18n();
  const [kind, setKind] = useState<ExpenseKind>('MATERIAL');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [rate, setRate] = useState('');
  const f = useApiForm();
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={f.formError} />
      <KindChips value={kind} onChange={setKind} />
      <TextField label={t('project.itemName')} placeholder={t('project.itemPlaceholder')} value={name} onChangeText={setName} maxLength={120} error={f.fieldErrors.name} />
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('project.quantity')} value={quantity} onChangeText={(v) => setQuantity(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" maxLength={10} error={f.fieldErrors.quantity} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('project.unit')} placeholder={t('project.unitPlaceholder')} value={unit} onChangeText={setUnit} maxLength={20} error={f.fieldErrors.unit} />
        </View>
      </Row>
      <MoneyInput label={t('project.rate')} value={rate} onChange={setRate} error={f.fieldErrors.rate} />
      <FormButtons
        busy={f.submitting}
        close={close}
        onSave={() =>
          f.submit(projectItemSchema, { kind, name, unit, quantity: Number(quantity) || 0, rate: Number(rate) }, async (d) => {
            await save('POST', '/items', d);
            close();
          })
        }
      />
    </View>
  );
}

function ExpenseForm({ save, close }: { save: Save; close: () => void }) {
  const { t } = useI18n();
  const [kind, setKind] = useState<ExpenseKind>('MATERIAL');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const f = useApiForm();
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={f.formError} />
      <KindChips value={kind} onChange={setKind} />
      <TextField label={t('project.expenseName')} placeholder={t('project.expensePlaceholder')} value={title} onChangeText={setTitle} maxLength={120} error={f.fieldErrors.title} />
      <MoneyInput label={t('money.amount')} value={amount} onChange={setAmount} error={f.fieldErrors.amount} />
      <FormButtons
        busy={f.submitting}
        close={close}
        onSave={() =>
          f.submit(projectExpenseSchema, { kind, title, amount: Number(amount) }, async (d) => {
            await save('POST', '/expenses', d);
            close();
          })
        }
      />
    </View>
  );
}
