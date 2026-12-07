import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space, type } from '@/lib/theme';

/** Navy header used by the four tabs. Children sit on the navy band (e.g. stats). */
export function Header({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  right?: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void };
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + space.md }]}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
        </View>
        {right ? (
          <Pressable onPress={right.onPress} hitSlop={12} style={styles.iconBtn}>
            <Ionicons name={right.icon} size={24} color={colors.white} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.navy, paddingHorizontal: space.lg, paddingBottom: space.xl, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  subtitle: { color: '#9FAABD', fontSize: type.small, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { color: colors.white, fontSize: 26, fontWeight: '900' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navySoft, alignItems: 'center', justifyContent: 'center' },
});
