import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { colors, type IconName } from './index';

/** A two-colour icon: the solid shape in a light orange behind the navy outline. */
export function ServiceIcon({ name, size = 28 }: { name: string; size?: number }) {
  const solid = name.replace(/-outline$/, '');
  return (
    <View style={{ width: size + 4, height: size + 4 }}>
      {solid !== name && solid in Ionicons.glyphMap ? <Ionicons name={solid as IconName} size={size} color={colors.accent} style={{ position: 'absolute', left: 4, top: 4, opacity: 0.38 }} /> : null}
      <Ionicons name={name as IconName} size={size} color={colors.primary} />
    </View>
  );
}
