import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text, colors, radius, spacing, type IconName } from './index';

/** Grouped list of tappable rows, like a settings screen. */
export function MenuGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {title ? (
        <Text variant="label" color={colors.textMuted} style={{ marginLeft: spacing.xs }}>
          {title}
        </Text>
      ) : null}
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>{children}</View>
    </View>
  );
}

export function MenuRow({
  icon,
  label,
  hint,
  onPress,
  right,
  last,
  tone = 'default',
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress?: () => void;
  right?: ReactNode;
  last?: boolean;
  tone?: 'default' | 'danger' | 'attention';
}) {
  const fg = tone === 'danger' ? colors.dangerText : colors.text;
  const iconBg = tone === 'attention' ? colors.accentSoft : tone === 'danger' ? colors.dangerSoft : colors.primarySoft;
  const iconFg = tone === 'attention' ? colors.accentText : tone === 'danger' ? colors.dangerText : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={19} color={iconFg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" color={fg}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" color={colors.textMuted}>
            {hint}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} /> : null)}
    </Pressable>
  );
}
