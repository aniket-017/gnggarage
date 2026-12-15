import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CommandProvider } from '@/components/command';
import { SessionProvider, useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

// Keep the logo splash on screen until the saved login has been checked,
// so the app opens straight onto the right screen with no flash.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 300, fade: true });

function RootStack() {
  const { ready, signedIn } = useSession();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null; // the splash screen is still showing
  return (
    <CommandProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy },
          headerTintColor: colors.white,
          headerTitleStyle: { fontWeight: '800' },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="job/[id]" options={{ title: '' }} />
          <Stack.Screen name="vehicle/[id]" options={{ title: '' }} />
          <Stack.Screen name="new-job" options={{ title: '', presentation: 'modal' }} />
          <Stack.Screen name="settings" options={{ title: '' }} />
          <Stack.Screen name="reminders" options={{ title: '' }} />
        </Stack.Protected>
      </Stack>
    </CommandProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <RootStack />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
