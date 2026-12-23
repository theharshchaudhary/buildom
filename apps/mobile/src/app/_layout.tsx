import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  useFonts,
} from '@expo-google-fonts/poppins';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { Stack, router, usePathname, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@buildom/shared';
import { AuthProvider, useAuth } from '../lib/auth';
import { isPrivate, setWaiting } from '../lib/guest';
import { ContentProvider } from '../lib/content';
import { I18nProvider, useI18n } from '../lib/i18n';
import { usePush } from '../lib/push';
import { usePublicConfig } from '../lib/queries';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

function Root() {
  const { ready, sessionKey } = useAuth();
  const { t } = useI18n();
  const [fontsLoaded] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold });

  usePush(ready && fontsLoaded ? sessionKey : null, usePublicConfig().data?.push, t('profile.notifications'));

  useEffect(() => {
    if (ready && fontsLoaded) SplashScreen.hideAsync();
  }, [ready, fontsLoaded]);

  // A link or an expired login can lead to a screen that needs an account: ask, then go on to it.
  const path = usePathname();
  const locked = ready && fontsLoaded && !sessionKey && isPrivate(path as Href);
  useEffect(() => {
    if (!locked) return;
    setWaiting(path as Href);
    router.replace('/join');
  }, [locked, path]);

  if (!ready || !fontsLoaded) return null;
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
          headerTitleStyle: { fontFamily: 'Poppins_600SemiBold' },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="customer" options={{ headerShown: false }} />
        <Stack.Screen name="worker" options={{ headerShown: false }} />
        <Stack.Screen name="supplier" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  // Refresh when the app comes back to the front, and stop polling while it is in the background.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ContentProvider>
          <I18nProvider>
            <AuthProvider>
              <Root />
            </AuthProvider>
          </I18nProvider>
        </ContentProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
