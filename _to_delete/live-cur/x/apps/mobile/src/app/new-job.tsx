import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { rupees, type AiResult } from '@gng/shared';
import { useCommand } from '@/components/command';
import { KeyboardScreen, useKeyboardHeight } from '@/components/KeyboardAware';
import { MicDock } from '@/components/MicDock';
import { Button, ErrorBanner, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useScreenContext } from '@/lib/useLoad';

type Form = { plate: string; makeModel: string; customerName: string; customerPhone: string; km: string; complaint: string };

/**
 * New job card. Speak (mic) to fill the form, or type. The mechanic checks it and taps Create.
 */
export default function NewJob() {
  const { t, refresh } = useSession();
  const { registerFill } = useCommand();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardHeight() > 0;
  useScreenContext('new-job');
  const [f, setF] = useState<Form>({ plate: '', makeModel: '', customerName: '', customerPhone: '', km: '', complaint: '' });
  const [items, setItems] = useState<AiResult['items']>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof Form) => (v: string) => setF((prev) => ({ ...prev, [k]: v }));

  // Voice on this screen fills the form instead of opening the confirm card.
  useFocusEffect(
    useCallback(() => {
      registerFill((r) => {
        setF((prev) => {
          const makeModel = [r.make, r.model].filter(Boolean).join(' ');
          const complaints = [prev.complaint, ...r.complaints].map((c) => c.trim()).filter(Boolean);
          return {
            plate: r.plate || prev.plate,
            makeModel: makeModel || prev.makeModel,
            customerName: r.customerName || prev.customerName,
            customerPhone: r.customerPhone || prev.customerPhone,
            km: r.km != null ? String(r.km) : prev.km,
            complaint: [...new Set(complaints)].join(', '),
          };
        });
        if (r.items.length) setItems((prev) => [...prev, ...r.items]);
      });
      return () => registerFill(null);
    }, [registerFill]),
  );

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
        km: f.km ? Number(f.km.replace(/\D/g, '')) : undefined,
        complaints: f.complaint.split(',').map((c) => c.trim()).filter(Boolean),
      });
      if (items.length) await api.addItems(job.id, items);
      refresh();
      router.replace(`/job/${job.id}`);
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: t('newJobManual') }} />
      <KeyboardScreen contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 200 }}>
        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Ionicons name="mic" size={20} color={colors.navy} />
          </View>
          <Text style={styles.bannerText}>{t('speakToFill')}</Text>
        </View>
        {err ? <ErrorBanner text={err} /> : null}
        <Field
          label={t('vehicleNo')}
          value={f.plate}
          onChangeText={(v) => set('plate')(v.toUpperCase())}
          autoCapitalize="characters"
          placeholder="MH12AB1234"
          style={{ fontSize: 22, fontWeight: '800', letterSpacing: 1.5 }}
        />
        <Field label={t('makeModel')} value={f.makeModel} onChangeText={set('makeModel')} placeholder="Honda Activa" />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1.2 }}>
            <Field label={t('customer')} value={f.customerName} onChangeText={set('customerName')} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('phone')} value={f.customerPhone} onChangeText={set('customerPhone')} keyboardType="phone-pad" />
          </View>
        </View>
        <Field label={t('km')} value={f.km} onChangeText={set('km')} keyboardType="number-pad" />
        <Field
          label={t('complaints')}
          value={f.complaint}
          onChangeText={set('complaint')}
          placeholder="Brake noise, Oil change"
          multiline
          style={{ minHeight: 80, paddingTop: 14 }}
        />
        {items.length ? (
          <View style={styles.items}>
            <Text style={styles.itemsTitle}>{t('partsSaid')}</Text>
            {items.map((it, i) => (
              <View key={i} style={styles.itemRow}>
                <Ionicons name={it.kind === 'part' ? 'cog' : 'hand-left'} size={16} color={it.kind === 'part' ? colors.amberDark : colors.blue} />
                <Text style={styles.itemName}>
                  {it.name}
                  {it.qty !== 1 ? ` ×${it.qty}` : ''}
                </Text>
                <Text style={styles.itemRate}>{it.rate != null ? rupees(it.rate * (it.qty || 1)) : '₹ ?'}</Text>
                <Pressable hitSlop={10} onPress={() => setItems((prev) => prev.filter((_, j) => j !== i))}>
                  <Ionicons name="close-circle" size={20} color={colors.textFaint} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Button
          title={t('create')}
          icon="checkmark-circle"
          variant="accent"
          loading={busy}
          disabled={f.plate.replace(/\W/g, '').length < 4}
          onPress={create}
        />
      </KeyboardScreen>
      {/* Hide the mic while typing so it doesn't cover the fields. */}
      {!keyboardOpen ? <MicDock bottom={insets.bottom + space.lg} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: space.md, backgroundColor: colors.amberTint, borderRadius: radius.md, padding: space.md, alignItems: 'flex-start' },
  bannerIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' },
  bannerText: { flex: 1, fontSize: type.body, color: colors.text, lineHeight: 22 },
  items: { backgroundColor: colors.white, borderRadius: radius.md, padding: space.md, gap: space.sm },
  itemsTitle: { fontSize: type.small, fontWeight: '700', color: colors.textSoft },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemName: { flex: 1, fontSize: type.body, color: colors.text },
  itemRate: { fontSize: type.body, fontWeight: '800', color: colors.text },
});
