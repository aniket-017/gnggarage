import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { rupees, type PeriodSummary } from '@gng/shared';
import { colors, space, type } from '@/lib/theme';

const HEIGHT = 96;

/**
 * Money collected per day as thin bars (one series, so no legend).
 * Tap a bar to read that day's collection and expenses.
 */
export function DayBars({ days, locale }: { days: PeriodSummary['days']; locale: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  if (!days.length) return null;
  const max = Math.max(1, ...days.map((d) => d.collected));
  const sel = picked != null ? days[picked] : days[days.length - 1];
  const label = (iso: string) => new Date(`${iso}T12:00:00+05:30`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.readout}>
        <Text style={styles.readDate}>{label(sel.date)}</Text>
        <Text style={styles.readValue}>{rupees(sel.collected)}</Text>
        {sel.expenses ? <Text style={styles.readExp}>− {rupees(sel.expenses)}</Text> : null}
      </View>
      <View style={styles.plot} accessibilityRole="image">
        <View style={styles.baseline} />
        {days.map((d, i) => {
          const h = d.collected ? Math.max(3, Math.round((d.collected / max) * HEIGHT)) : 0;
          const on = i === (picked ?? days.length - 1);
          return (
            <Pressable
              key={d.date}
              onPress={() => setPicked(i)}
              style={styles.slot}
              hitSlop={{ top: 12, bottom: 12 }}
              accessibilityLabel={`${label(d.date)}: ${rupees(d.collected)}`}
            >
              <View style={[styles.bar, { height: h, backgroundColor: on ? colors.green : '#8FD3AE' }]} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{label(days[0].date)}</Text>
        <Text style={styles.axisText}>{label(days[days.length - 1].date)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  readDate: { fontSize: type.small, color: colors.textSoft, fontWeight: '700' },
  readValue: { fontSize: type.bodyLg, color: colors.text, fontWeight: '800', fontVariant: ['tabular-nums'] },
  readExp: { fontSize: type.small, color: colors.textSoft, fontVariant: ['tabular-nums'] },
  plot: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  baseline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.border },
  slot: { flex: 1, height: HEIGHT, justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4, maxWidth: 28, alignSelf: 'center', width: '100%' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { fontSize: 12, color: colors.textFaint },
});
