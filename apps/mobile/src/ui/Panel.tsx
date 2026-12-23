import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Switch, View } from 'react-native';
import { NotificationBell } from './NotificationBell';
import { Avatar, Row, Text, colors, radius, shadows, spacing } from './index';

/** The white top of a home screen: who you are, the bell, then whatever matters most. Undoes the list's own padding. */
export function TopPanel({ avatar, name, title, place, children }: { avatar?: string; name: string; title: string; place?: string | null; children?: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        margin: -spacing.xl,
        marginBottom: 0,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.md,
        paddingBottom: spacing.xl,
        gap: spacing.lg,
        borderBottomLeftRadius: radius.xl,
        borderBottomRightRadius: radius.xl,
      }}
    >
      <Row gap={spacing.md}>
        <Avatar uri={avatar} name={name} size={46} />
        <View style={{ flex: 1 }}>
          <Text variant="h2" color={colors.primary} numberOfLines={1}>
            {title}
          </Text>
          {place ? (
            <Row gap={4}>
              <Ionicons name="location" size={14} color={colors.accent} />
              <Text variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
                {place}
              </Text>
            </Row>
          ) : null}
        </View>
        <NotificationBell />
      </Row>
      {children}
    </View>
  );
}

/** Open for business or not, switched right from the home screen. */
export function OpenSwitch({ on, label, offHint, onChange }: { on: boolean; label: string; offHint: string; onChange: (on: boolean) => void }) {
  return (
    <Row
      gap={spacing.md}
      style={{ backgroundColor: on ? colors.successSoft : colors.surfaceMuted, borderRadius: radius.lg, paddingLeft: spacing.lg, paddingRight: spacing.md, minHeight: 56, paddingVertical: spacing.sm }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: on ? colors.success : colors.textSubtle }} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" color={on ? colors.successText : colors.text}>
          {label}
        </Text>
        {on ? null : (
          <Text variant="caption" color={colors.textMuted}>
            {offHint}
          </Text>
        )}
      </View>
      <Switch value={on} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: colors.success, false: colors.borderStrong }} thumbColor="#fff" />
    </Row>
  );
}

/** A few numbers side by side. `alert` ones need something done. */
export function Counts({ items }: { items: { label: string; value: string; alert?: boolean }[] }) {
  return (
    <Row gap={0} style={{ alignItems: 'stretch' }}>
      {items.map((i, n) => (
        <View key={i.label} style={{ flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: spacing.xs, borderLeftWidth: n ? 1 : 0, borderLeftColor: colors.border }}>
          <Text variant="h2" color={i.alert ? colors.accentText : colors.primary} numberOfLines={1}>
            {i.value}
          </Text>
          <Text variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
            {i.label}
          </Text>
        </View>
      ))}
    </Row>
  );
}

/** One amount of money on its own card. */
export function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, ...shadows.card }}>
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
      <Text variant="h2" color={colors.primary}>
        {value}
      </Text>
    </View>
  );
}
