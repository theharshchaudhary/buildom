import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { useCanSave, useToggleFavourite } from '../lib/favourites';
import { useI18n } from '../lib/i18n';
import { colors } from './index';

/** Saves a worker or shop to find again. */
export function HeartButton({ kind, id }: { kind: 'workers' | 'shops'; id: string }) {
  const { t } = useI18n();
  const canSave = useCanSave();
  const { saved, toggle } = useToggleFavourite(kind, id);
  if (!canSave) return null;
  return (
    <Pressable
      onPress={toggle}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={t(saved ? 'saved.remove' : 'saved.save')}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={saved ? 'heart' : 'heart-outline'} size={26} color={saved ? colors.accent : colors.primary} />
    </Pressable>
  );
}
