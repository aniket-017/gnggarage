import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FormModal } from '@/components/FormModal';
import { JobCard } from '@/components/JobCard';
import { Button, Card, Empty, ErrorBanner, Field, Loading, PlateChip, SectionTitle, formatPlate } from '@/components/ui';
import { api } from '@/lib/api';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';

export default function VehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, refresh } = useSession();
  useScreenContext('vehicle');
  const v = useLoad(() => api.vehicle(id), [id]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [remOpen, setRemOpen] = useState(false);
  const [rem, setRem] = useState({ months: '3', km: '' });
  const [remBusy, setRemBusy] = useState(false);

  if (!v.data) {
    return <View style={{ flex: 1, padding: space.lg }}>{v.error ? <ErrorBanner text={v.error} onRetry={v.reload} /> : <Loading />}</View>;
  }
  const { vehicle, customer, jobs, reminder } = v.data;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'en' ? 'en-IN' : `${lang}-IN`, { day: 'numeric', month: 'short', year: 'numeric' });
  const defaultKmGap = vehicle.type === '4W' ? '10000' : vehicle.type === '3W' ? '5000' : '3000';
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

      <SectionTitle
        right={
          <Button
            title={reminder ? t('change') : t('setReminder')}
            icon="notifications-outline"
            variant="ghost"
            compact
            onPress={() => {
              setRem({ months: '3', km: vehicle.lastKm ? defaultKmGap : '' });
              setErr(null);
              setRemOpen(true);
            }}
          />
        }
      >
        {t('nextService')}
      </SectionTitle>
      <Card style={styles.remCard}>
        <Ionicons name="notifications" size={22} color={reminder ? colors.amberDark : colors.textFaint} />
        {reminder ? (
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name}>{day(reminder.dueOn)}</Text>
            {reminder.dueKm ? <Text style={styles.sub}>{t('atKm').replace('{km}', reminder.dueKm.toLocaleString('en-IN'))}</Text> : null}
            {reminder.sentAt ? <Text style={[styles.sub, { color: colors.green }]}>✓ {t('sentOn')} {day(reminder.sentAt)}</Text> : null}
          </View>
        ) : (
          <Text style={[styles.sub, { flex: 1 }]}>—</Text>
        )}
      </Card>

      <SectionTitle>{t('history')}</SectionTitle>
      {jobs.length === 0 ? <Empty icon="time-outline" text={t('nothingFound')} /> : null}
      <View style={{ gap: space.md }}>
        {jobs.map((j) => (
          <JobCard key={j.id} job={j} />
        ))}
      </View>

      <FormModal visible={remOpen} title={t('setReminder')} onClose={() => setRemOpen(false)}>
        {err ? <ErrorBanner text={err} /> : null}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field label={t('afterMonths')} keyboardType="number-pad" value={rem.months} onChangeText={(x) => setRem({ ...rem, months: x.replace(/\D/g, '') })} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('afterKm')} keyboardType="number-pad" value={rem.km} onChangeText={(x) => setRem({ ...rem, km: x.replace(/\D/g, '') })} placeholder={defaultKmGap} />
          </View>
        </View>
        {vehicle.lastKm ? <Text style={styles.sub}>{t('kmNow').replace('{km}', vehicle.lastKm.toLocaleString('en-IN'))}</Text> : null}
        <Button
          title={t('save')}
          icon="checkmark-circle"
          variant="accent"
          loading={remBusy}
          disabled={!Number(rem.months) && !Number(rem.km)}
          onPress={async () => {
            setRemBusy(true);
            setErr(null);
            try {
              await api.setVehicleReminder(id, { months: Number(rem.months) || null, km: Number(rem.km) || null });
              setRemOpen(false);
              refresh();
            } catch (e) {
              setErr(errorText(e, t));
            } finally {
              setRemBusy(false);
            }
          }}
        />
      </FormModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  vehicle: { fontSize: type.title, fontWeight: '800', color: colors.text },
  sub: { fontSize: type.body, color: colors.textSoft },
  customer: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.bg, borderRadius: radius.md, padding: space.md },
  name: { fontSize: type.bodyLg, fontWeight: '700', color: colors.text },
  remCard: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  call: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' },
});
