import { View } from 'react-native';
import { colors, radius } from './index';

export function ProgressBar({ value, of, color = colors.success }: { value: number; of: number; color?: string }) {
  const pct = of > 0 ? Math.min(100, (value / of) * 100) : 0;
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
      <View style={{ height: 8, width: `${pct}%`, backgroundColor: color }} />
    </View>
  );
}
