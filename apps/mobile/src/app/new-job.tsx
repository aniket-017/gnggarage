import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Button, ErrorBanner, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { errorText, useSession } from '@/lib/session';
import { colors, space } from '@/lib/theme';

/** Typing fallback for when voice isn't convenient. */
export default function NewJob() {
  const { t, refresh } = useSession();
  const [f, setF] = useState({ plate: '', makeModel: '', customerName: '', customerPhone: '', km: '', complaint: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const [make, ...model] = f.makeModel.trim().split(' ');
      const job = await api.createJob({
        plate: f.plate,
        make: make || undefined,
        model: model.join(' ') || undefined,
        customerName: f.customerName || undefined,
        customerPhone: f.customerPhone || undefined,
        km: f.km ? Number(f.km) : undefined,
        complaints: f.complaint.split(',').map((c) => c.trim()).filter(Boolean),
      });
      refresh();
      router.replace(`/job/${job.id}`);
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: t('newJobManual') }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }} keyboardShouldPersistTaps="handled">
        {err ? <ErrorBanner text={err} /> : null}
        <Field label={t('vehicleNo')} value={f.plate} onChangeText={(v) => set('plate')(v.toUpperCase())} autoCapitalize="characters" placeholder="MH12AB1234" style={{ fontSize: 22, fontWeight: '800', letterSpacing: 1.5 }} autoFocus />
        <Field label={t('makeModel')} value={f.makeModel} onChangeText={set('makeModel')} placeholder="Honda Activa" />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1.2 }}><Field label={t('customer')} value={f.customerName} onChangeText={set('customerName')} /></View>
          <View style={{ flex: 1 }}><Field label={t('phone')} value={f.customerPhone} onChangeText={set('customerPhone')} keyboardType="phone-pad" /></View>
        </View>
        <Field label={t('km')} value={f.km} onChangeText={set('km')} keyboardType="number-pad" />
        <Field label={t('complaints')} value={f.complaint} onChangeText={set('complaint')} placeholder="Brake noise, Oil change" multiline style={{ minHeight: 80, paddingTop: 14 }} />
        <Button title={t('create')} icon="checkmark-circle" variant="accent" loading={busy} disabled={f.plate.replace(/\W/g, '').length < 4} onPress={create} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
