import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MicDock } from '@/components/MicDock';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

const BAR = 64;

export default function TabsLayout() {
  const { t } = useSession();
  const insets = useSafeAreaInsets();
  const icon =
    (name: keyof typeof Ionicons.glyphMap) =>
    ({ color, focused }: { color: ColorValue; focused: boolean }) => (
      <Ionicons name={(focused ? name : `${name}-outline`) as keyof typeof Ionicons.glyphMap} size={26} color={color as string} />
    );
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          lazy: true,
          tabBarActiveTintColor: colors.navy,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarLabelStyle: { fontSize: 13, fontWeight: '700' },
          tabBarStyle: { height: BAR + insets.bottom, paddingTop: 6, borderTopColor: colors.border, backgroundColor: colors.white },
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
