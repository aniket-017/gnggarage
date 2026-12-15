import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { JobSummary } from '@gng/shared';
import { colors, font, space, statusColor, type } from '@/lib/theme';
import { Card, Money, PlateChip, StatusChip } from './ui';

export function JobCard({ job }: { job: JobSummary }) {
  const c = statusColor[job.status];
  return (
    <Card onPress={() => router.push(`/job/${job.id}`)} style={styles.card}>
      <View style={[styles.stripe, { backgroundColor: c.fg }]} />
      <View style={{ flex: 1, gap: space.sm }}>
        <View style={styles.top}>
          <PlateChip plate={job.plate} />
          <Text style={styles.number}>#{job.number}</Text>
        </View>
        <Text style={styles.vehicle} numberOfLines={1}>
          {job.vehicleLabel}
          {job.customerName ? <Text style={styles.customer}>{'\u2002·\u2002'}{job.customerName}</Text> : null}
        </Text>
        <View style={styles.bottom}>
          <StatusChip status={job.status} />
          <View style={styles.amount}>
            <Money value={job.total} size={type.bodyLg} />
            <Ionicons name="chevron-forward" size={20} color={colors.textFaint} />
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: space.md, paddingLeft: space.md, overflow: 'hidden' },
  stripe: { width: 5, borderRadius: 3, marginVertical: -4 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  number: { color: colors.textFaint, ...font.bold, fontSize: type.small },
  vehicle: { fontSize: type.bodyLg, ...font.bold, color: colors.text },
  customer: { ...font.medium, color: colors.textSoft },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
