import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, space, type } from '@/lib/theme';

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
      {/* Large faint gear: the garage mark, behind the header content */}
      <View pointerEvents="none" style={styles.mark}>
        <Ionicons name="cog" size={190} color="rgba(255,255,255,0.045)" />
      </View>
      <View pointerEvents="none" style={styles.rule} />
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
  wrap: {
    backgroundColor: colors.navy,
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: space.lg,
    overflow: 'hidden',
  },
  mark: { position: 'absolute', right: -46, top: -28 },
  rule: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: colors.amber, opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  subtitle: { color: colors.navyMuted, fontSize: 14, ...font.semibold },
  title: { color: colors.white, fontSize: 28, lineHeight: 34, ...font.heavy },
  iconBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.navyTile, borderWidth: 1, borderColor: colors.navyLine, alignItems: 'center', justifyContent: 'center' },
});
