import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, shadow, space, type } from '@/lib/theme';

export function Toast({ text, kind }: { text: string; kind: 'ok' | 'error' }) {
  const insets = useSafeAreaInsets();
  const ok = kind === 'ok';
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + space.sm }]}>
      <View style={[styles.toast, { backgroundColor: ok ? colors.navy : colors.red }]}>
        <Ionicons name={ok ? 'checkmark-circle' : 'alert-circle'} size={24} color={ok ? colors.amber : colors.white} />
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    ...shadow,
  },
  text: { color: colors.white, fontSize: type.body, ...font.bold, flexShrink: 1 },
});
