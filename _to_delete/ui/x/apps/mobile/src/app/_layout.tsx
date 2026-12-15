import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CommandProvider } from '@/components/command';
import { SessionProvider, useSession } from '@/lib/session';
import { colors, font, fontFiles } from '@/lib/theme';

// Keep the logo splash on screen until the saved login has been checked,
// so the app opens straight onto the right screen with no flash.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 300, fade: true });

function RootStack() {
  const { ready, signedIn } = useSession();
  // Brand font for headings and amounts. If it fails to load, the system font is used.
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const fontsDone = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready && fontsDone) SplashScreen.hideAsync().catch(() => {});
  }, [ready, fontsDone]);
  if (!ready || !fontsDone) return null; // the splash screen is still showing
  return (
    <CommandProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy },
          headerTintColor: colors.white,
          headerTitleStyle: { ...font.heavy, fontSize: 20 },
          headerShadowVisible: false,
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
