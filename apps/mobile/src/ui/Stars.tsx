import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { colors, spacing } from './index';

const FIVE = [1, 2, 3, 4, 5];

function Star({ on, size }: { on: boolean; size: number }) {
  return <Ionicons name={on ? 'star' : 'star-outline'} size={size} color={on ? colors.accent : colors.borderStrong} />;
}

/** Five stars. Without onChange they only show a rating. */
export function Stars({ value, onChange, size = 30 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  const { t } = useI18n();
  if (!onChange) {
    return (
      <View accessible accessibilityLabel={t('shop.stars', { count: value })} style={{ flexDirection: 'row', gap: 2 }}>
        {FIVE.map((n) => (
          <Star key={n} on={n <= value} size={size} />
        ))}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {FIVE.map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: n === value }} accessibilityLabel={t('shop.stars', { count: n })}>
          <Star on={n <= value} size={size} />
        </Pressable>
      ))}
    </View>
  );
}
