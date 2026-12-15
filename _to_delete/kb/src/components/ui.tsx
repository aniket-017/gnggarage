import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { rupees, type JobStatus } from '@gng/shared';
import { useSession } from '@/lib/session';
import { statusLabel } from '@/lib/i18n';
import { colors, radius, shadow, space, statusColor, touch, type } from '@/lib/theme';
import { useEnsureVisible } from './KeyboardAware';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'accent' | 'ghost' | 'danger' | 'success';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
};

export function Button({ title, onPress, icon, variant = 'primary', loading, disabled, style, compact }: ButtonProps) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        compact && { minHeight: 44, paddingHorizontal: space.md },
        { backgroundColor: v.bg, borderColor: v.border },
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={compact ? 18 : 22} color={v.fg} />}
          <Text style={[styles.buttonText, { color: v.fg }, compact && { fontSize: type.body }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const buttonVariants = {
  primary: { bg: colors.navy, fg: colors.white, border: colors.navy },
  accent: { bg: colors.amber, fg: colors.navy, border: colors.amber },
  ghost: { bg: colors.card, fg: colors.navy, border: colors.border },
  danger: { bg: colors.redTint, fg: colors.red, border: colors.redTint },
  success: { bg: colors.green, fg: colors.white, border: colors.green },
};

export function StatusChip({ status }: { status: JobStatus }) {
  const { lang } = useSession();
  const c = statusColor[status];
  return (
    <View style={[styles.chip, { backgroundColor: c.bg }]}>
      <View style={[styles.dot, { backgroundColor: c.fg }]} />
      <Text style={[styles.chipText, { color: c.fg }]}>{statusLabel[lang][status]}</Text>
    </View>
  );
}

/** Indian number plate look: white plate, black border, bold letters. */
export function PlateChip({ plate, large }: { plate: string; large?: boolean }) {
  return (
    <View style={[styles.plate, large && { paddingHorizontal: 14, paddingVertical: 6 }]}>
      <Text style={[styles.plateText, large && { fontSize: 22 }]}>{formatPlate(plate)}</Text>
    </View>
  );
}

export function formatPlate(p: string) {
  // MH12AB1234 -> MH 12 AB 1234
  const m = p.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ') : p;
}

export function Money({ value, style, size = type.amount }: { value: number; style?: StyleProp<any>; size?: number }) {
  return <Text style={[{ fontSize: size, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] }, style]}>{rupees(value)}</Text>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Field({ label, warn, style, onFocus, ...props }: TextInputProps & { label?: string; warn?: boolean }) {
  const ensureVisible = useEnsureVisible();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={[styles.label, warn && { color: colors.amberDark }]}>{label}{warn ? '  ⚠' : ''}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textFaint}
        {...props}
        onFocus={(e) => {
          ensureVisible();
          onFocus?.(e);
        }}
        style={[styles.input, warn && { borderColor: colors.amber, backgroundColor: colors.amberTint }, style]}
      />
    </View>
  );
}

export function Empty({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={34} color={colors.amberDark} />
      </View>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: space.xxl, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={colors.navy} />
    </View>
  );
}

export function ErrorBanner({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <Pressable onPress={onRetry} style={styles.errorBanner}>
      <Ionicons name="cloud-offline-outline" size={20} color={colors.red} />
      <Text style={{ color: colors.red, flex: 1, fontSize: type.body }}>{text}</Text>
      {onRetry ? <Ionicons name="refresh" size={20} color={colors.red} /> : null}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, on && { backgroundColor: colors.navy, borderColor: colors.navy }]}
          >
            <Text style={[styles.segmentText, on && { color: colors.white }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.lg,
    ...shadow,
  },
  button: {
    minHeight: touch.min,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonText: { fontSize: type.bodyLg, fontWeight: '700' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: type.small, fontWeight: '700' },
  plate: {
    alignSelf: 'flex-start',
    borderWidth: 2,
    borderColor: colors.navy,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    backgroundColor: colors.white,
  },
  plateText: { fontSize: 17, fontWeight: '800', letterSpacing: 1.2, color: colors.navy, fontVariant: ['tabular-nums'] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.sm },
  sectionTitle: { fontSize: type.bodyLg, fontWeight: '800', color: colors.text },
  label: { fontSize: type.small, fontWeight: '700', color: colors.textSoft, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    minHeight: touch.min,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: type.bodyLg,
    color: colors.text,
    backgroundColor: colors.white,
  },
  empty: { alignItems: 'center', padding: space.xxl, gap: space.md },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.amberTint, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: type.body, color: colors.textSoft, textAlign: 'center', lineHeight: 24 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.redTint,
    padding: space.md,
    borderRadius: radius.md,
    marginBottom: space.md,
  },
  segment: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  segmentItem: {
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontSize: type.body, fontWeight: '700', color: colors.text },
});
