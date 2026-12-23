import { Stack, router, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { colors } from '@buildom/shared';
import { useAuth } from '../../lib/auth';
import { takeWaiting } from '../../lib/guest';

const HOME = { CUSTOMER: '/customer/home', WORKER: '/worker/jobs', SUPPLIER: '/supplier/orders' } as const;

export default function AuthLayout() {
  const { user } = useAuth();
  if (user) return <SignedIn role={user.role} />;
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTitle: '',
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
    </Stack>
  );
}

/** Clears what they looked at as a guest, opens their home, and then what they were about to do. */
function SignedIn({ role }: { role: string }) {
  const navigation = useNavigation();
  useEffect(() => {
    const next = takeWaiting();
    if (navigation.canGoBack()) (navigation as unknown as { popToTop: () => void }).popToTop();
    router.replace(HOME[role as keyof typeof HOME] ?? '/');
    // Workers and shops can't book or post jobs, so only customers go on to it.
    if (next && role === 'CUSTOMER') router.push(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
