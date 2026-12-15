import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { rupees, type Customer, type PaymentMode, type Period } from '@gng/shared';
import { DayBars } from '@/components/DayBars';
import { FormModal } from '@/components/FormModal';
import { Header } from '@/components/Header';
import { Button, Card, Empty, ErrorBanner, Field, IconChip, Money, SectionTitle, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import { paymentLabel } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { colors, font, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';
import { openWhatsApp } from '@/lib/whatsapp';

export default function MoneyTab() {
  const { t, lang, garage, refresh } = useSession();
  useScreenContext('money');
  const [period, setPeriod] = useState<Period>('today');
  const summary = useLoad(() => api.summary(period), [period]);
  const expenses = useLoad(() => api.expenses(period), [period]);
  const udhaar = useLoad(() => api.udhaarList());
  const [expOpen, setExpOpen] = useState(false);
  const [exp, setExp] = useState({ amount: '', note: '' });
  const locale = lang === 'en' ? 'en-IN' : `${lang}-IN`;
  const [payFor, setPayFor] = useState<Customer | null>(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const s = summary.data;
  const tiles = [
    { label: `${t('billed')}${s?.billsCount ? ` · ${s.billsCount} ${t('bills')}` : ''}`, value: s?.billed ?? 0, icon: 'receipt' as const, color: colors.blue, tint: colors.blueTint },
    { label: t('expenses'), value: s?.expenses ?? 0, icon: 'wallet' as const, color: colors.red, tint: colors.redTint },
    { label: t('udhaarGiven'), value: s?.newUdhaar ?? 0, icon: 'time' as const, color: colors.amberDark, tint: colors.amberTint },
    { label: t('udhaarBack'), value: s?.udhaarReceived ?? 0, icon: 'return-down-back' as const, color: colors.green, tint: colors.greenTint },
  ];
  const modes = s ? (['cash', 'upi', 'card'] as const).filter((m) => s.byMode[m] > 0) : [];

  const saveExpense = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.addExpense(Math.round(Number(exp.amount)), exp.note.trim() || null);
      setExpOpen(false);
      refresh();
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  const removeExpense = (id: string, label: string) =>
    Alert.alert(t('remove'), label, [
      { text: '✕', style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteExpense(id);
            refresh();
          } catch (e) {
            Alert.alert(t('error'), errorText(e, t));
          }
        },
      },
    ]);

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
        refreshControl={<RefreshControl refreshing={summary.refreshing} onRefresh={() => { void summary.reload(); void udhaar.reload(); void expenses.reload(); }} />}
      >
        <Header title={t('money')}>
          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>{t('totalUdhaar')}</Text>
            <Text style={styles.totalValue}>{rupees(s?.totalUdhaar ?? 0)}</Text>
          </View>
        </Header>
        <View style={{ padding: space.lg }}>
          {summary.error && summary.data == null ? <ErrorBanner text={summary.error} onRetry={summary.reload} /> : null}
          <Segmented<Period>
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'today', label: t('periodToday') },
              { value: 'week', label: t('periodWeek') },
              { value: 'month', label: t('periodMonth') },
            ]}
          />

          <Card style={styles.hero}>
            <Text style={styles.tileLabel}>{t('collected')}</Text>
            <Money value={s?.collected ?? 0} size={type.hero} style={{ color: colors.green }} />
            {modes.length ? (
              <Text style={styles.modes}>{modes.map((m) => `${paymentLabel[lang][m]} ${rupees(s!.byMode[m])}`).join('   ')}</Text>
            ) : null}
            <View style={styles.netRow}>
              <Text style={styles.netLabel}>{t('inHand')}</Text>
              <Money value={s?.net ?? 0} size={type.bodyLg} style={{ color: (s?.net ?? 0) < 0 ? colors.red : colors.text }} />
            </View>
            {s && period !== 'today' && s.days.length > 1 ? (
              <View style={{ marginTop: space.sm }}>
                <Text style={[styles.tileLabel, { marginBottom: space.sm }]}>{t('byDay')}</Text>
                <DayBars days={s.days} locale={locale} />
              </View>
            ) : null}
          </Card>

          <View style={styles.grid}>
            {tiles.map((x) => (
              <Card key={x.label} style={styles.tile}>
                <IconChip icon={x.icon} color={x.color} tint={x.tint} />
                <Text style={styles.tileLabel}>{x.label}</Text>
                <Money value={x.value} size={22} />
              </Card>
            ))}
          </View>

          <SectionTitle
            right={
              <Button
                title={t('add')}
                icon="add-circle-outline"
                variant="ghost"
                compact
                onPress={() => {
                  setExp({ amount: '', note: '' });
                  setErr(null);
                  setExpOpen(true);
                }}
              />
            }
          >
            {t('expenses')}
          </SectionTitle>
          {expenses.data?.length === 0 ? <Text style={styles.muted}>{t('noExpenses')}</Text> : null}
          {expenses.data?.length ? (
            <Card style={{ paddingVertical: space.xs }}>
              {expenses.data.map((e, i) => (
                <Pressable
                  key={e.id}
                  onLongPress={() => removeExpense(e.id, `${e.note ?? t('expenses')} · ${rupees(e.amount)}`)}
                  style={[styles.expRow, i > 0 && styles.expBorder]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.expNote}>{e.note || t('expenses')}</Text>
                    <Text style={styles.owePhone}>
                      {new Date(e.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
                    </Text>
                  </View>
                  <Money value={e.amount} size={type.bodyLg} />
                  <Pressable hitSlop={10} onPress={() => removeExpense(e.id, `${e.note ?? t('expenses')} · ${rupees(e.amount)}`)} accessibilityLabel={t('remove')}>
                    <Ionicons name="trash-outline" size={20} color={colors.textFaint} />
                  </Pressable>
                </Pressable>
              ))}
            </Card>
          ) : null}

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

      <FormModal visible={expOpen} title={t('addExpense')} onClose={() => setExpOpen(false)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Field label={t('amount')} keyboardType="number-pad" value={exp.amount} onChangeText={(v) => setExp({ ...exp, amount: v.replace(/\D/g, '') })} style={{ fontSize: 24, ...font.heavy }} placeholder="₹" />
        <Field label={t('whatFor')} value={exp.note} onChangeText={(v) => setExp({ ...exp, note: v })} placeholder="Chai, bijli bill, rent…" />
        <Button title={t('save')} icon="checkmark-circle" variant="accent" loading={busy} disabled={!(Number(exp.amount) > 0)} onPress={saveExpense} />
      </FormModal>

      <FormModal visible={!!payFor} title={`${t('received')} · ${payFor?.name ?? ''}`} onClose={() => setPayFor(null)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Field label={t('amount')} keyboardType="number-pad" value={amount} onChangeText={setAmount} style={{ fontSize: 24, ...font.heavy }} />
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
  totalBox: { backgroundColor: colors.navyTile, borderWidth: 1, borderColor: colors.navyLine, borderRadius: radius.md, padding: space.lg, gap: 4 },
  totalLabel: { color: '#9FAABD', fontSize: type.small, ...font.bold },
  totalValue: { color: colors.amber, fontSize: 32, ...font.heavy, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
  hero: { gap: 4, marginTop: space.lg },
  modes: { fontSize: type.small, color: colors.textSoft, ...font.bold },
  netRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, marginTop: space.sm, paddingTop: space.sm },
  netLabel: { fontSize: type.small, color: colors.textSoft, ...font.bold, flex: 1 },
  muted: { fontSize: type.body, color: colors.textSoft },
  expRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
  expBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  expNote: { fontSize: type.body, ...font.bold, color: colors.text },
  tile: { width: '47%', flexGrow: 1, gap: 8 },
  tileLabel: { fontSize: type.small, color: colors.textSoft, ...font.bold },
  owe: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  oweName: { fontSize: type.bodyLg, ...font.bold, color: colors.text },
  owePhone: { fontSize: type.small, color: colors.textSoft },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
