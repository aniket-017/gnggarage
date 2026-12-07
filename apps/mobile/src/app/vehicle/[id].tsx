import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { JobCard } from '@/components/JobCard';
import { Button, Card, Empty, ErrorBanner, Loading, PlateChip, SectionTitle, formatPlate } from '@/components/ui';
import { api } from '@/lib/api';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';

export default function VehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, refresh } = useSession();
  useScreenContext('vehicle');
  const v = useLoad(() => api.vehicle(id), [id]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!v.data) {
    return <View style={{ flex: 1, padding: space.lg }}>{v.error ? <ErrorBanner text={v.error} onRetry={v.reload} /> : <Loading />}</View>;
  }
  const { vehicle, customer, jobs } = v.data;
  const open = jobs.find((j) => j.status !== 'closed');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: formatPlate(vehicle.plate) }} />
      {err ? <ErrorBanner text={err} /> : null}
      <Card style={{ gap: space.md }}>
        <PlateChip plate={vehicle.plate} large />
        <Text style={styles.vehicle}>{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || vehicle.type}</Text>
        {vehicle.lastKm ? <Text style={styles.sub}>{vehicle.lastKm.toLocaleString('en-IN')} km</Text> : null}
        {customer ? (
          <View style={styles.customer}>
            <Ionicons name="person-circle" size={36} color={colors.textFaint} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{customer.name}</Text>
              {customer.phone ? <Text style={styles.sub}>{customer.phone}</Text> : null}
            </View>
            {customer.phone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${customer.phone}`)} style={styles.call}>
                <Ionicons name="call" size={20} color={colors.navy} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {customer && customer.udhaarBalance > 0 ? (
          <Text style={{ color: colors.amberDark, fontWeight: '800', fontSize: type.body }}>
            {t('udhaar')}: ₹{customer.udhaarBalance.toLocaleString('en-IN')}
          </Text>
        ) : null}
      </Card>

      <View style={{ marginTop: space.lg }}>
        {open ? (
          <Button title={`${t('job')} #${open.number}`} icon="arrow-forward" variant="primary" onPress={() => router.push(`/job/${open.id}`)} />
        ) : (
          <Button
            title={t('create') + ' ' + t('job')}
            icon="add-circle"
            variant="accent"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const j = await api.newJobForVehicle(id);
                refresh();
                router.replace(`/job/${j.id}`);
              } catch (e) {
                setErr(errorText(e, t));
              } finally {
                setBusy(false);
              }
            }}
          />
        )}
      </View>

      <SectionTitle>{t('history')}</SectionTitle>
      {jobs.length === 0 ? <Empty icon="time-outline" text={t('nothingFound')} /> : null}
      <View style={{ gap: space.md }}>
        {jobs.map((j) => (
          <JobCard key={j.id} job={j} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  vehicle: { fontSize: type.title, fontWeight: '800', color: colors.text },
  sub: { fontSize: type.body, color: colors.textSoft },
  customer: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.bg, borderRadius: radius.md, padding: space.md },
  name: { fontSize: type.bodyLg, fontWeight: '700', color: colors.text },
  call: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' },
});
