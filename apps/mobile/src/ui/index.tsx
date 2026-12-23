import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius, shadows, spacing, themeVersion, typography } from '@buildom/shared';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { mediaUrl } from '../lib/api';
import { useContent } from '../lib/content';
import { useI18n } from '../lib/i18n';

export { colors, radius, shadows, spacing, typography };
export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Styles that use the brand colours, made on first use: the colours staff chose are not known yet when files load. */
export function themed<T extends object>(make: () => T): T {
  let made: T | undefined;
  let version = -1;
  return new Proxy({} as T, {
    get: (_, key) => {
      if (!made || version !== themeVersion()) {
        made = make();
        version = themeVersion();
      }
      return made[key as keyof T];
    },
  });
}

// ---------- text ----------

type Variant = keyof typeof typography;

export function Text({
  variant = 'body',
  color = colors.text,
  style,
  children,
  numberOfLines,
  selectable,
}: {
  variant?: Variant;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  return (
    <RNText numberOfLines={numberOfLines} selectable={selectable} style={[typography[variant], { color }, style]}>
      {children}
    </RNText>
  );
}

// ---------- layout ----------

export function Screen({
  children,
  scroll = true,
  edges = ['top', 'bottom'],
  style,
  background = colors.background,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  background?: string;
}) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[{ padding: spacing.xl, gap: spacing.lg, flexGrow: 1 }, style]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, padding: spacing.xl, gap: spacing.lg }, style]}>{children}</View>
  );
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })} accessibilityRole="button">
      {content}
    </Pressable>
  );
}

export function Row({ children, gap = spacing.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Logo({ size = 96 }: { size?: number }) {
  const { t } = useI18n();
  const { logoUrl } = useContent().brand;
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <Image
      source={logoUrl && broken !== logoUrl ? { uri: mediaUrl(logoUrl) } : require('../../assets/logo.png')}
      onError={() => setBroken(logoUrl)}
      style={{ width: size, height: size }}
      accessibilityLabel={t('common.appName')}
      resizeMode="contain"
    />
  );
}

// ---------- buttons ----------

type ButtonKind = 'primary' | 'accent' | 'outline' | 'ghost';

const buttonColors = themed<Record<ButtonKind, { bg: string; pressed: string; fg: string; border?: string }>>(() => ({
  primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: colors.onPrimary },
  accent: { bg: colors.accent, pressed: colors.accentPressed, fg: colors.onAccent },
  outline: { bg: colors.surface, pressed: colors.surfaceMuted, fg: colors.primary, border: colors.borderStrong },
  ghost: { bg: 'transparent', pressed: colors.surfaceMuted, fg: colors.primary },
}));

export function Button({
  title,
  onPress,
  kind = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const c = buttonColors[kind];
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? c.pressed : c.bg, opacity: disabled ? 0.5 : 1 },
        c.border ? { borderWidth: 1, borderColor: c.border } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <Row gap={spacing.sm}>
          {icon ? <Ionicons name={icon} size={18} color={c.fg} /> : null}
          <Text variant="button" color={c.fg} style={{ flexShrink: 1, textAlign: 'center' }}>
            {title}
          </Text>
        </Row>
      )}
    </Pressable>
  );
}

// ---------- form fields ----------

export function TextField({
  label,
  error,
  prefix,
  secure,
  style,
  ...input
}: TextInputProps & { label?: string; error?: string; prefix?: string; secure?: boolean }) {
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? <Text variant="label">{label}</Text> : null}
      <View
        style={[
          styles.field,
          { borderColor: error ? colors.danger : focused ? colors.primary : colors.border },
        ]}
      >
        {prefix ? (
          <Text variant="bodyStrong" color={colors.textMuted} style={{ marginRight: spacing.sm }}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          {...input}
          secureTextEntry={secure && hidden}
          placeholderTextColor={colors.textSubtle}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.input, style]}
          accessibilityLabel={label ?? input.accessibilityLabel}
        />
        {secure ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t(hidden ? 'auth.showPassword' : 'auth.hidePassword')}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color={colors.dangerText}>
          {t(error)}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorBanner({ message }: { message?: string | null }) {
  const { t } = useI18n();
  if (!message) return null;
  return (
    <Row style={styles.banner}>
      <Ionicons name="alert-circle" size={18} color={colors.dangerText} />
      <Text variant="caption" color={colors.dangerText} style={{ flex: 1 }}>
        {t(message)}
      </Text>
    </Row>
  );
}

// ---------- badges ----------

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent'; icon?: IconName }) {
  const tones = {
    neutral: [colors.surfaceMuted, colors.textMuted],
    success: [colors.successSoft, colors.successText],
    warning: [colors.warningSoft, colors.warningText],
    danger: [colors.dangerSoft, colors.dangerText],
    info: [colors.primarySoft, colors.primary],
    accent: [colors.accentSoft, colors.accentText],
  } as const;
  const [bg, fg] = tones[tone];
  return (
    <Row gap={4} style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text variant="caption" color={fg} style={{ fontFamily: typography.label.fontFamily }}>
        {label}
      </Text>
    </Row>
  );
}

/** Level 1 shows nothing; 2–3 show "Verified"; 4 shows "Buildom Trusted" in brand orange. */
export function VerificationBadge({ level }: { level: number }) {
  const { t } = useI18n();
  if (level >= 4) return <Badge label={t('provider.trusted')} tone="accent" icon="shield-checkmark" />;
  if (level >= 2) return <Badge label={t('provider.verified')} tone="info" icon="checkmark-circle" />;
  return null;
}

export function Rating({ value, count }: { value: number; count?: number }) {
  return (
    <Row gap={3}>
      <Ionicons name="star" size={13} color={colors.accent} />
      <Text variant="label">{value ? value.toFixed(1) : '–'}</Text>
      {count !== undefined ? (
        <Text variant="caption" color={colors.textMuted}>
          ({count})
        </Text>
      ) : null}
    </Row>
  );
}

export function Avatar({ uri, name, size = 48 }: { uri?: string; name: string; size?: number }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text variant="bodyStrong" color={colors.primary}>
        {initials}
      </Text>
    </View>
  );
}

export function EmptyState({ icon, message }: { icon: IconName; message: string }) {
  return (
    <View style={{ alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={36} color={colors.primary} />
      </View>
      <Text color={colors.textMuted} style={{ textAlign: 'center', maxWidth: 280 }}>
        {message}
      </Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.card,
  },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    minHeight: 50,
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.md,
  },
  banner: {
    backgroundColor: colors.dangerSoft,
    padding: spacing.md,
    borderRadius: radius.md,
  },
}));
