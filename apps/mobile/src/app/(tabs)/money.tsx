import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { rupees, type Customer, type PaymentMode } from '@gng/shared';
import { FormModal } from '@/components/FormModal';
import { Header } from '@/components/Header';
import { Button, Card, Empty, ErrorBanner, Field, Money, SectionTitle, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import { paymentLabel } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';
import { openWhatsApp } from '@/lib/whatsapp';

export default function MoneyTab() {
  const { t, lang, garage, refresh } = useSession();
  useScreenContext('money');
  const summary = useLoad(() => api.today());
  const udhaar = useLoad(() => api.udhaarList());
  const [payFor, setPayFor] = useState<Customer | null>(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const s = summary.data;
  const tiles = [
    { label: t('collectedToday'), value: s?.collected ?? 0, icon: 'cash' as const, color: colors.green },
    { label: t('billed'), value: s?.billed ?? 0, icon: 'receipt' as const, color: colors.blue },
    { label: t('expenses'), value: s?.expenses ?? 0, icon: 'wallet' as const, color: colors.red },
    { label: `${t('udhaar')} +`, value: s?.newUdhaar ?? 0, icon: 'time' as const, color: colors.amberDark },
  ];

  const savePayment = async () => {
    if (!payFor) return;
    setBusy(true);
    setErr(null);
    try {
      await api.receivePayment(payFor.id, Number(amount), mode);
      setPayFor(null);
      refresh();
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 180 }}
        refreshControl={<RefreshControl refreshing={summary.refreshing} onRefresh={() => { void summary.reload(); void udhaar.reload(); }} />}
      >
        <Header title={t('money')}>
          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>{t('totalUdhaar')}</Text>
            <Text style={styles.totalValue}>{rupees(s?.totalUdhaar ?? 0)}</Text>
          </View>
        </Header>
        <View style={{ padding: space.lg }}>
          {summary.error && summary.data == null ? <ErrorBanner text={summary.error} onRetry={summary.reload} /> : null}
          <View style={styles.grid}>
            {tiles.map((x) => (
              <Card key={x.label} style={styles.tile}>
                <Ionicons name={x.icon} size={22} color={x.color} />
                <Text style={styles.tileLabel}>{x.label}</Text>
                <Money value={x.value} size={22} />
              </Card>
            ))}
          </View>

          <SectionTitle>{t('whoOwes')}</SectionTitle>
          {udhaar.data?.length === 0 ? <Empty icon="happy-outline" text="0" /> : null}
          <View style={{ gap: space.md }}>
            {udhaar.data?.map((c) => (
              <Card key={c.id} style={styles.owe}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.oweName}>{c.name}</Text>
                  {c.phone ? <Text style={styles.owePhone}>{c.phone}</Text> : null}
                </View>
                <Money value={c.udhaarBalance} size={type.bodyLg} style={{ color: colors.amberDark }} />
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    openWhatsApp(
                      c.phone,
                      `Namaste ${c.name}, ${garage?.name ?? ''} mein aapka ${rupees(c.udhaarBalance)} baaki hai. Kripya jaldi jama karein. Dhanyavaad!`,
                    )
                  }
                  style={[styles.iconBtn, { backgroundColor: colors.greenTint }]}
                >
                  <Ionicons name="logo-whatsapp" size={22} color={colors.green} />
                </Pressable>
                <Pressable
                  hitSlop={8}
                  onPress={() => {
                    setPayFor(c);
                    setAmount(String(c.udhaarBalance));
                    setMode('cash');
                    setErr(null);
                  }}
                  style={[styles.iconBtn, { backgroundColor: colors.amber }]}
                >
                  <Ionicons name="cash" size={22} color={colors.navy} />
                </Pressable>
              </Card>
            ))}
          </View>
        </View>
      </ScrollView>

      <FormModal visible={!!payFor} title={`${t('received')} · ${payFor?.name ?? ''}`} onClose={() => setPayFor(null)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Field label={t('amount')} keyboardType="number-pad" value={amount} onChangeText={setAmount} style={{ fontSize: 24, fontWeight: '800' }} />
        <Segmented<PaymentMode>
          value={mode}
          onChange={setMode}
          options={(['cash', 'upi', 'card'] as PaymentMode[]).map((m) => ({ value: m, label: paymentLabel[lang][m] }))}
        />
        <Button title={t('save')} icon="checkmark-circle" variant="accent" loading={busy} disabled={!(Number(amount) > 0)} onPress={savePayment} />
      </FormModal>
    </View>
  );
}

const styles = StyleSheet.create({
  totalBox: { backgroundColor: colors.navySoft, borderRadius: radius.md, padding: space.lg, gap: 4 },
  totalLabel: { color: '#9FAABD', fontSize: type.small, fontWeight: '700' },
  totalValue: { color: colors.amber, fontSize: 32, fontWeight: '900', fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { width: '47%', flexGrow: 1, gap: 6 },
  tileLabel: { fontSize: type.small, color: colors.textSoft, fontWeight: '700' },
  owe: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  oweName: { fontSize: type.bodyLg, fontWeight: '700', color: colors.text },
  owePhone: { fontSize: type.small, color: colors.textSoft },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
