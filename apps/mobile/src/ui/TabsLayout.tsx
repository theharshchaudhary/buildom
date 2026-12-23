import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Role } from '@buildom/shared';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { colors, shadows, type IconName } from './index';

export interface TabDef {
  name: string;
  titleKey: string;
  icon: IconName;
  iconActive: IconName;
}

/** Bottom tabs for one role. Guests see the customer's; anyone else is sent back to the role router. */
export function RoleTabs({ role, tabs }: { role: Role; tabs: TabDef[] }) {
  const { user, guest } = useAuth();
  const { t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  if (user ? user.role !== role : !(guest && role === 'CUSTOMER')) return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarLabelStyle: { fontFamily: 'Poppins_500Medium', fontSize: 11, lineHeight: 18 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: 0, height: 70 + bottom, paddingTop: 7, paddingBottom: bottom + 5, ...shadows.raised },
        tabBarIconStyle: { width: 56, height: 30 },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.titleKey),
            tabBarIcon: ({ color, focused }) => (
              <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.primarySoft : 'transparent' }}>
                <Ionicons name={focused ? tab.iconActive : tab.icon} color={color as string} size={22} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
