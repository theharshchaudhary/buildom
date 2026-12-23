import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { Platform } from 'react-native';
import type { Role } from '@buildom/shared';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { colors, type IconName } from './index';

export interface TabDef {
  name: string;
  titleKey: string;
  icon: IconName;
  iconActive: IconName;
}

/** Bottom tabs for one role. Anyone else is sent back to the role router. */
export function RoleTabs({ role, tabs }: { role: Role; tabs: TabDef[] }) {
  const { user } = useAuth();
  const { t } = useI18n();
  if (!user || user.role !== role) return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarLabelStyle: { fontFamily: 'Poppins_500Medium', fontSize: 11, lineHeight: 16 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, ...(Platform.OS === 'web' ? { height: 62, paddingBottom: 6 } : {}) },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.titleKey),
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons name={focused ? tab.iconActive : tab.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
