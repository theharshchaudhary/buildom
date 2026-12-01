import { Pressable, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { Text, colors, radius } from './index';

/** EN | नेपाली switch. */
export function LanguageToggle() {
  const { locale, setLocale } = useI18n();
  const options = [
    { value: 'en', label: 'EN' },
    { value: 'ne', label: 'नेपाली' },
  ] as const;
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, padding: 3 }}
    >
      {options.map((o) => {
        const active = locale === o.value;
        return (
          <Pressable
            key={o.value}
            onPress={() => setLocale(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 4,
              borderRadius: radius.pill,
              backgroundColor: active ? colors.surface : 'transparent',
            }}
          >
            <Text variant="label" color={active ? colors.primary : colors.textMuted}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
