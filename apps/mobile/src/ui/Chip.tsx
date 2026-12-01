import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { Text, colors, radius, spacing, type IconName } from './index';

/** Selectable pill used for single-choice options (days, time slots, services, addresses). */
export function Chip({
  label,
  sublabel,
  selected,
  disabled,
  onPress,
  icon,
}: {
  label: string;
  sublabel?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {icon ? <Ionicons name={icon} size={16} color={selected ? colors.primary : colors.textMuted} /> : null}
      <Text variant="label" color={selected ? colors.primary : colors.text}>
        {label}
        {sublabel ? (
          <Text variant="caption" color={colors.textMuted}>
            {`  ${sublabel}`}
          </Text>
        ) : null}
      </Text>
    </Pressable>
  );
}
