import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MicDock } from '@/components/MicDock';
import { useSession } from '@/lib/session';
import { colors, font } from '@/lib/theme';

const BAR = 64;

export default function TabsLayout() {
  const { t } = useSession();
  const insets = useSafeAreaInsets();
  const icon =
    (name: keyof typeof Ionicons.glyphMap) =>
    ({ color, focused }: { color: ColorValue; focused: boolean }) => (
      // The chosen tab sits on an amber pill.
      <View style={[styles.pill, focused && styles.pillOn]}>
        <Ionicons name={(focused ? name : `${name}-outline`) as keyof typeof Ionicons.glyphMap} size={24} color={color as string} />
      </View>
    );
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          lazy: true,
          tabBarActiveTintColor: colors.navy,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarLabelStyle: { fontSize: 13, ...font.bold, marginTop: 2 },
          tabBarStyle: {
            height: BAR + insets.bottom,
            paddingTop: 8,
            borderTopWidth: 0,
            backgroundColor: colors.white,
            shadowColor: '#0E1A2B',
            shadowOpacity: 0.08,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: -2 },
            elevation: 12,
          },
          tabBarItemStyle: { gap: 2 },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t('today'), tabBarIcon: icon('today') }} />
        <Tabs.Screen name="vehicles" options={{ title: t('vehicles'), tabBarIcon: icon('car-sport') }} />
        <Tabs.Screen name="money" options={{ title: t('money'), tabBarIcon: icon('wallet') }} />
        <Tabs.Screen name="stock" options={{ title: t('stock'), tabBarIcon: icon('cube') }} />
      </Tabs>
      <MicDock bottom={BAR + insets.bottom + 12} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { width: 58, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: colors.amberTint },
});
