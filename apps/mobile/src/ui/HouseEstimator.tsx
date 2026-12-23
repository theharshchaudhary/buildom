import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, View } from 'react-native';
import { useGo } from '../lib/guest';
import { useI18n } from '../lib/i18n';
import { usePublicConfig } from '../lib/queries';
import { Button, Row, Text, colors, radius, shadows, spacing } from './index';

const FINISHES = ['Basic', 'Standard', 'Premium'] as const;
type Finish = (typeof FINISHES)[number];
const SIZES = [600, 800, 1000, 1250, 1500, 2000];
const MAX_FLOORS = 4;
const FLOOR_H = 34;
/** One aana of land, the way plots are measured in the valley. */
const AANA_SQFT = 342.25;

/** A house that grows as you add floors, with what it would roughly cost. Staff set the rates; 0 hides a finish. */
export function HouseEstimator() {
  const { t, locale } = useI18n();
  const go = useGo();
  const config = usePublicConfig().data;
  const [floors, setFloors] = useState(2);
  const [size, setSize] = useState(2);
  const [picked, setFinish] = useState<Finish>('Standard');
  const finishes = FINISHES.filter((f) => (config?.[`buildCost${f}`] ?? 0) > 0);
  if (!finishes.length) return null;
  const finish = finishes.includes(picked) ? picked : finishes[0];
  const area = SIZES[size] * floors;
  const total = area * config![`buildCost${finish}`]!;
  const number = (n: number, digits = 0) => new Intl.NumberFormat(locale === 'ne' ? 'ne-NP' : 'en-IN', { maximumFractionDigits: digits }).format(n);
  const price = total >= 1e7 ? t('estimate.crore', { amount: number(total / 1e7, 2) }) : t('estimate.lakh', { amount: number(total / 1e5, 1) });

  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', ...shadows.card }}>
      <View style={{ backgroundColor: colors.primarySoft, height: 216 }}>
        <View style={{ padding: spacing.lg, width: '60%', gap: 2, zIndex: 1 }}>
          <Text variant="h2" color={colors.primary}>
            {t('estimate.title')}
          </Text>
          <Text variant="caption" color={colors.textMuted}>
            {t('estimate.hint')}
          </Text>
        </View>
        <View style={{ position: 'absolute', left: spacing.lg, bottom: spacing.lg, zIndex: 1 }}>
          <Text variant="caption" color={colors.textMuted}>
            {t('estimate.about')}
          </Text>
          <Text variant="display" color={colors.primary} style={{ fontSize: 23, lineHeight: 34 }}>
            {price}
          </Text>
        </View>
        <House floors={floors} finish={finish} wide={size} />
      </View>
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Stepper label={t('estimate.floors')} value={number(floors)} less={floors > 1} more={floors < MAX_FLOORS} onChange={(d) => setFloors(floors + d)} />
        <Stepper
          label={t('estimate.size')}
          hint={t('estimate.aana', { count: number(SIZES[size] / AANA_SQFT, 1) })}
          value={t('estimate.sqft', { count: number(SIZES[size]) })}
          less={size > 0}
          more={size < SIZES.length - 1}
          onChange={(d) => setSize(size + d)}
        />
        <Row gap={0} style={{ backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 3 }}>
          {finishes.map((f) => (
            <Pressable
              key={f}
              onPress={() => setFinish(f)}
              accessibilityRole="radio"
              accessibilityState={{ checked: f === finish }}
              style={{ flex: 1, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: f === finish ? colors.primary : 'transparent' }}
            >
              <Text variant="label" color={f === finish ? colors.onPrimary : colors.textMuted}>
                {t(`estimate.finish${f}`)}
              </Text>
            </Pressable>
          ))}
        </Row>
        <Button title={t('estimate.plan')} kind="accent" onPress={() => go({ pathname: '/projects/new', params: { area: String(area), budget: String(total) } })} />
      </View>
    </View>
  );
}

function Stepper({ label, hint, value, less, more, onChange }: { label: string; hint?: string; value: string; less: boolean; more: boolean; onChange: (d: 1 | -1) => void }) {
  const { t } = useI18n();
  const step = (d: 1 | -1, on: boolean) => (
    <Pressable
      onPress={() => onChange(d)}
      disabled={!on}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${t(d > 0 ? 'estimate.more' : 'estimate.less')}`}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.border : colors.primarySoft, opacity: on ? 1 : 0.4 })}
    >
      <Ionicons name={d > 0 ? 'add' : 'remove'} size={20} color={colors.primary} />
    </Pressable>
  );
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {hint ? (
          <Text variant="caption" color={colors.textMuted}>
            {hint}
          </Text>
        ) : null}
      </View>
      {step(-1, less)}
      <Text variant="bodyStrong" color={colors.primary} style={{ minWidth: 84, textAlign: 'center' }}>
        {value}
      </Text>
      {step(1, more)}
    </Row>
  );
}

const BRICK = '#B5573A';
const LOOK: Record<Finish, { wall: () => string; slab: string; trim: () => string }> = {
  // Bare brick, painted plaster, then a full colour front.
  Basic: { wall: () => BRICK, slab: '#B9BEC8', trim: () => '#8E3F28' },
  Standard: { wall: () => '#FFFFFF', slab: '#C9CED8', trim: () => colors.primary },
  Premium: { wall: () => colors.primary, slab: '#FFFFFF', trim: () => colors.accent },
};

/** Drawn the way houses go up here: flat roof, water tank, and the pillar rods left standing for the next floor. */
function House({ floors, finish, wide }: { floors: number; finish: Finish; wide: number }) {
  const look = LOOK[finish];
  const width = 92 + wide * 5;
  return (
    <View style={{ position: 'absolute', right: 14, bottom: 0, alignItems: 'center' }} accessible={false} importantForAccessibility="no-hide-descendants">
      {floors < MAX_FLOORS ? (
        <View style={{ width: width - 12, height: 26, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          {[0, 1, 2, 3].map((i) => (
            <Row key={i} gap={2} style={{ alignItems: 'flex-end' }}>
              <View style={{ width: 1.5, height: 15, backgroundColor: '#8E5A3C' }} />
              <View style={{ width: 1.5, height: 19, backgroundColor: '#8E5A3C' }} />
            </Row>
          ))}
          <View style={{ position: 'absolute', left: width * 0.38, bottom: 0, alignItems: 'center' }}>
            <View style={{ width: 9, height: 3, borderRadius: 2, backgroundColor: '#1E222B' }} />
            <View style={{ width: 22, height: 19, borderRadius: 4, backgroundColor: '#2B303B', justifyContent: 'space-evenly' }}>
              <View style={{ height: 1, backgroundColor: '#4A5161' }} />
              <View style={{ height: 1, backgroundColor: '#4A5161' }} />
            </View>
          </View>
        </View>
      ) : null}
      {Array.from({ length: floors }, (_, i) => floors - 1 - i).map((level) => (
        <Rise key={level} still={level < 2}>
          <View style={{ width: width + 8, height: 4, marginLeft: -4, backgroundColor: look.slab, borderRadius: 1 }} />
          <View style={{ width, height: FLOOR_H, backgroundColor: look.wall(), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' }}>
            {level === 0 ? (
              <>
                <Window trim={look.trim()} />
                <View style={{ width: 16, height: 26, alignSelf: 'flex-end', backgroundColor: look.trim(), borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
                <Window trim={look.trim()} />
              </>
            ) : (
              [0, 1, 2].map((w) => <Window key={w} trim={look.trim()} balcony={finish === 'Premium' && w === 1} />)
            )}
          </View>
        </Rise>
      ))}
      <View style={{ width: width + 22, height: 7, backgroundColor: '#9AA2B1', borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
    </View>
  );
}

function Window({ trim, balcony }: { trim: string; balcony?: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 17, height: 18, borderWidth: 2, borderColor: trim, backgroundColor: '#BFD9F2', borderRadius: 2, alignItems: 'center' }}>
        <View style={{ width: 1.5, flex: 1, backgroundColor: trim }} />
      </View>
      {balcony ? <View style={{ position: 'absolute', bottom: -4, width: 26, height: 6, backgroundColor: trim, borderRadius: 1 }} /> : null}
    </View>
  );
}

/** A new floor drops into place. */
function Rise({ children, still }: { children: ReactNode; still: boolean }) {
  const y = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) =>
      reduce ? y.setValue(1) : Animated.spring(y, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start(),
    );
  }, [still, y]);
  return <Animated.View style={{ opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-34, 0] }) }] }}>{children}</Animated.View>;
}
