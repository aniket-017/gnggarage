import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps, type ReactNode } from 'react';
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
import { cardShadow, colors, font, radius, space, statusColor, touch, type } from '@/lib/theme';
import { useEnsureVisible } from './KeyboardAware';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.92, transform: [{ scale: 0.985 }] }, style]}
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
        variant === 'accent' || variant === 'primary' || variant === 'success' ? styles.buttonLift : null,
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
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
    <View style={styles.plate} accessibilityLabel={formatPlate(plate)}>
      {/* Blue IND band, as on Indian high-security plates */}
      <View style={[styles.plateBand, large && { width: 16 }]}>
        <Text style={[styles.plateInd, large && { fontSize: 7 }]}>{'I\nN\nD'}</Text>
      </View>
      <Text style={[styles.plateText, large && { fontSize: 22, paddingHorizontal: 12, paddingVertical: 4 }]}>{formatPlate(plate)}</Text>
    </View>
  );
}

export function formatPlate(p: string) {
  // MH12AB1234 -> MH 12 AB 1234
  const m = p.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ') : p;
}

export function Money({ value, style, size = type.amount }: { value: number; style?: StyleProp<any>; size?: number }) {
  return <Text style={[{ fontSize: size, ...font.heavy, color: colors.text, fontVariant: ['tabular-nums'] }, style]}>{rupees(value)}</Text>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Field({ label, warn, style, onFocus, onBlur, ...props }: TextInputProps & { label?: string; warn?: boolean }) {
  const ensureVisible = useEnsureVisible();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={[styles.label, warn && { color: colors.amberDark }]}>{label}{warn ? '  ⚠' : ''}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textFaint}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          ensureVisible();
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.inputFocus, warn && { borderColor: colors.amber, backgroundColor: colors.amberTint }, style]}
      />
    </View>
  );
}

/** A tappable settings-style row: icon, label, chevron. */
export function ListRow({ icon, label, onPress, danger, last }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.listRow, !last && styles.listRowLine, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.listIcon, danger && { backgroundColor: colors.redTint }]}>
        <Ionicons name={icon} size={19} color={danger ? colors.red : colors.navy} />
      </View>
      <Text style={[styles.listLabel, danger && { color: colors.red }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );
}

/** Small icon on a tinted circle, used on stat tiles. */
export function IconChip({ icon, color, tint }: { icon: IconName; color: string; tint: string }) {
  return (
    <View style={[styles.iconChip, { backgroundColor: tint }]}>
      <Ionicons name={icon} size={18} color={color} />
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
            style={[styles.segmentItem, on && styles.segmentOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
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
    ...cardShadow,
  },
  buttonLift: { shadowColor: '#0E1A2B', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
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
  buttonText: { fontSize: type.bodyLg, ...font.bold },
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
  chipText: { fontSize: type.small, ...font.bold },
  plate: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 2,
    borderColor: colors.navy,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  plateBand: { width: 13, backgroundColor: '#1F4FA8', alignItems: 'center', justifyContent: 'center' },
  plateInd: { color: colors.white, fontSize: 6, lineHeight: 7, ...font.heavy, textAlign: 'center' },
  plateText: { fontSize: 17, ...font.heavy, letterSpacing: 1.2, color: colors.navy, fontVariant: ['tabular-nums'], paddingHorizontal: 9, paddingVertical: 2 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.sm },
  sectionTitle: { fontSize: 20, ...font.heavy, color: colors.text },
  label: { fontSize: 14, ...font.semibold, color: colors.textSoft },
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
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  listRowLine: { borderBottomWidth: 1, borderBottomColor: colors.border },
  listIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  listLabel: { flex: 1, fontSize: type.body, ...font.semibold, color: colors.text },
  iconChip: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  inputFocus: { borderColor: colors.navy, borderWidth: 2 },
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
  // A track with the chosen option lifted out of it.
  segment: { flexDirection: 'row', backgroundColor: '#E3E6EC', borderRadius: radius.md, padding: 4, gap: 4 },
  segmentItem: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: space.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.navy, ...cardShadow },
  segmentText: { fontSize: type.body, ...font.bold, color: colors.textSoft, textAlign: 'center' },
});
