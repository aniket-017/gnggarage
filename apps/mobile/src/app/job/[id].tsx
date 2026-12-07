import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JOB_STATUSES, rupees, type JobItem, type JobStatus, type PaymentMode } from '@gng/shared';
import { FormModal } from '@/components/FormModal';
import { MicDock } from '@/components/MicDock';
import { Button, Card, ErrorBanner, Field, Loading, Money, PlateChip, SectionTitle, Segmented, StatusChip } from '@/components/ui';
import { api } from '@/lib/api';
import { paymentLabel, statusLabel } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, statusColor, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';
import { openWhatsApp } from '@/lib/whatsapp';

const ACTION_BAR = 84;
// The status strip shows the main path; "closed" is set by the Delivered button.
const STRIP: JobStatus[] = JOB_STATUSES.filter((s) => s !== 'closed');

export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, refresh } = useSession();
  const insets = useSafeAreaInsets();
  useScreenContext('job', id);
  const job = useLoad(() => api.job(id), [id]);
  const [editItem, setEditItem] = useState<JobItem | null>(null);
  const [itemForm, setItemForm] = useState({ qty: '', rate: '' });
  const [billOpen, setBillOpen] = useState(false);
  const [billAmount, setBillAmount] = useState('');
  const [billMode, setBillMode] = useState<PaymentMode>('cash');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const d = job.data;
  const locked = d ? d.status === 'billed' || d.status === 'closed' : false;

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setErr(null);
    try {
      await fn();
      refresh();
      return true;
    } catch (e) {
      setErr(errorText(e, t));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const share = (kind: 'estimate' | 'bill') =>
    run(kind, async () => {
      const { text, phone } = await api.shareText(id, kind);
      await openWhatsApp(phone, text);
      if (kind === 'estimate' && d?.status === 'received') await api.setStatus(id, 'estimate_sent');
    });

  if (!d) {
    return (
      <View style={{ flex: 1, padding: space.lg }}>
        <Stack.Screen options={{ title: t('job') }} />
        {job.error ? <ErrorBanner text={job.error} onRetry={job.reload} /> : <Loading />}
      </View>
    );
  }

  const due = d.invoice ? d.invoice.total - d.invoice.paid : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: `${t('job')} #${d.number}` }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: ACTION_BAR + 160 }}>
        {err ? <ErrorBanner text={err} /> : null}

        <Card style={{ gap: space.md }}>
          <View style={styles.rowBetween}>
            <PlateChip plate={d.vehicle.plate} large />
            <StatusChip status={d.status} />
          </View>
          <Text style={styles.vehicle}>{[d.vehicle.make, d.vehicle.model].filter(Boolean).join(' ') || d.vehicle.type}</Text>
          <View style={styles.metaRow}>
            {d.customer ? (
              <View style={styles.meta}>
                <Ionicons name="person" size={16} color={colors.textSoft} />
                <Text style={styles.metaText}>{d.customer.name}</Text>
              </View>
            ) : null}
            {d.kmIn ? (
              <View style={styles.meta}>
                <Ionicons name="speedometer" size={16} color={colors.textSoft} />
                <Text style={styles.metaText}>{d.kmIn.toLocaleString('en-IN')} km</Text>
              </View>
            ) : null}
          </View>
          {d.customer?.phone ? (
            <View style={styles.contactRow}>
              <Pressable onPress={() => Linking.openURL(`tel:${d.customer!.phone}`)} style={styles.contactBtn}>
                <Ionicons name="call" size={18} color={colors.navy} />
                <Text style={styles.contactText}>{d.customer.phone}</Text>
              </Pressable>
              <Pressable onPress={() => openWhatsApp(d.customer!.phone, '')} style={[styles.contactBtn, { backgroundColor: colors.greenTint }]}>
                <Ionicons name="logo-whatsapp" size={18} color={colors.green} />
              </Pressable>
            </View>
          ) : null}
        </Card>

        {/* Status strip: tap to move the job along */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {STRIP.map((s, i) => {
            const idx = STRIP.indexOf(d.status === 'closed' ? 'billed' : d.status);
            const done = i <= idx;
            const current = s === d.status;
            const c = statusColor[s];
            return (
              <Pressable
                key={s}
                disabled={locked || s === 'billed'}
                onPress={() => run('status', () => api.setStatus(id, s))}
                style={[styles.step, done && { backgroundColor: c.bg, borderColor: c.fg }, current && { borderWidth: 2 }]}
              >
                <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={done ? c.fg : colors.textFaint} />
                <Text style={[styles.stepText, done && { color: c.fg }]}>{statusLabel[lang][s]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <SectionTitle>{t('complaints')}</SectionTitle>
        <View style={styles.complaints}>
          {d.complaints.length === 0 ? <Text style={styles.muted}>—</Text> : null}
          {d.complaints.map((c, i) => (
            <View key={i} style={styles.complaint}>
              <Ionicons name="alert-circle" size={16} color={colors.amberDark} />
              <Text style={styles.complaintText}>{c}</Text>
            </View>
          ))}
        </View>

        <SectionTitle>{t('items')}</SectionTitle>
        <Card style={{ paddingVertical: space.sm }}>
          {d.items.length === 0 ? <Text style={[styles.muted, { paddingVertical: space.md }]}>{t('noItems')}</Text> : null}
          {d.items.map((it, i) => (
            <Pressable
              key={it.id}
              disabled={locked}
              onPress={() => {
                setEditItem(it);
                setItemForm({ qty: String(it.qty), rate: String(it.rate) });
              }}
              style={[styles.item, i > 0 && styles.itemBorder]}
            >
              <View style={[styles.kind, it.kind === 'labour' && { backgroundColor: colors.blueTint }]}>
                <Ionicons name={it.kind === 'part' ? 'cog' : 'hand-left'} size={16} color={it.kind === 'part' ? colors.amberDark : colors.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{it.name}</Text>
                <Text style={styles.itemSub}>
                  {it.qty} × {rupees(it.rate)}
                </Text>
              </View>
              <Text style={[styles.itemAmt, it.rate === 0 && { color: colors.amberDark }]}>{it.rate === 0 ? '₹ ?' : rupees(it.qty * it.rate)}</Text>
            </Pressable>
          ))}
        </Card>

        <Card style={[styles.totals, { marginTop: space.md }]}>
          {d.totals.gst > 0 ? (
            <View style={styles.rowBetween}>
              <Text style={styles.muted}>GST</Text>
              <Text style={styles.muted}>{rupees(d.totals.gst)}</Text>
            </View>
          ) : null}
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>{t('total')}</Text>
            <Money value={d.invoice?.total ?? d.totals.total} size={type.hero} />
          </View>
          {d.invoice ? (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.muted}>{d.invoice.number} · {t('paid')}</Text>
                <Text style={[styles.muted, { color: colors.green, fontWeight: '700' }]}>{rupees(d.invoice.paid)}</Text>
              </View>
              {due > 0 ? (
                <View style={styles.rowBetween}>
                  <Text style={[styles.muted, { color: colors.amberDark }]}>{t('due')}</Text>
                  <Text style={{ color: colors.amberDark, fontWeight: '800', fontSize: type.bodyLg }}>{rupees(due)}</Text>
                </View>
              ) : null}
            </>
          ) : null}
        </Card>
      </ScrollView>

      <MicDock bottom={ACTION_BAR + insets.bottom + 12} />

      <View style={[styles.actionBar, { paddingBottom: insets.bottom + space.sm }]}>
        {!locked ? (
          <>
            <Button title={t('sendEstimate')} icon="logo-whatsapp" variant="ghost" loading={busy === 'estimate'} disabled={!d.items.length} onPress={() => share('estimate')} style={{ flex: 1 }} />
            <Button
              title={t('makeBill')}
              icon="receipt"
              variant="primary"
              disabled={!d.items.length}
              onPress={() => {
                setBillAmount(String(d.totals.total));
                setBillMode('cash');
                setErr(null);
                setBillOpen(true);
              }}
              style={{ flex: 1 }}
            />
          </>
        ) : (
          <>
            <Button title={t('sendBill')} icon="logo-whatsapp" variant="success" loading={busy === 'bill'} onPress={() => share('bill')} style={{ flex: 1 }} />
            {d.status !== 'closed' ? (
              <Button title={t('markDelivered')} icon="checkmark-done" variant="ghost" loading={busy === 'status'} onPress={() => run('status', () => api.setStatus(id, 'closed'))} style={{ flex: 1 }} />
            ) : null}
          </>
        )}
      </View>

      <FormModal visible={!!editItem} title={editItem?.name ?? ''} onClose={() => setEditItem(null)}>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}><Field label={t('qty')} keyboardType="decimal-pad" value={itemForm.qty} onChangeText={(v) => setItemForm({ ...itemForm, qty: v })} /></View>
          <View style={{ flex: 1.4 }}><Field label={t('rate')} keyboardType="number-pad" value={itemForm.rate} onChangeText={(v) => setItemForm({ ...itemForm, rate: v })} style={{ fontWeight: '800' }} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Button
            title=""
            icon="trash"
            variant="danger"
            onPress={async () => {
              if (await run('item', () => api.deleteItem(id, editItem!.id))) setEditItem(null);
            }}
            style={{ width: 64 }}
          />
          <Button
            title={t('save')}
            icon="checkmark-circle"
            variant="accent"
            loading={busy === 'item'}
            onPress={async () => {
              const ok = await run('item', () =>
                api.updateItem(id, editItem!.id, { qty: Number(itemForm.qty) || 1, rate: Math.round(Number(itemForm.rate) || 0) }),
              );
              if (ok) setEditItem(null);
            }}
            style={{ flex: 1 }}
          />
        </View>
      </FormModal>

      <FormModal visible={billOpen} title={`${t('makeBill')} · ${rupees(d.totals.total)}`} onClose={() => setBillOpen(false)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Text style={styles.muted}>{t('billPaymentQ')}</Text>
        <Segmented<PaymentMode>
          value={billMode}
          onChange={(m) => {
            setBillMode(m);
            if (m === 'udhaar') setBillAmount('0');
            else if (billAmount === '0') setBillAmount(String(d.totals.total));
          }}
          options={(['cash', 'upi', 'card', 'udhaar'] as PaymentMode[]).map((m) => ({ value: m, label: paymentLabel[lang][m] }))}
        />
        {billMode !== 'udhaar' ? (
          <Field label={t('paid')} keyboardType="number-pad" value={billAmount} onChangeText={setBillAmount} style={{ fontSize: 24, fontWeight: '800' }} />
        ) : null}
        {billMode !== 'udhaar' && Number(billAmount) < d.totals.total ? (
          <Text style={{ color: colors.amberDark, fontWeight: '700', fontSize: type.body }}>
            {t('due')} ({t('udhaar')}): {rupees(d.totals.total - (Number(billAmount) || 0))}
          </Text>
        ) : null}
        <Button
          title={t('makeBill')}
          icon="receipt"
          variant="accent"
          loading={busy === 'bill-make'}
          onPress={async () => {
            const ok = await run('bill-make', () =>
              api.makeBill(id, billMode === 'udhaar' ? 0 : Math.round(Number(billAmount) || 0), billMode),
            );
            if (ok) setBillOpen(false);
          }}
        />
      </FormModal>
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vehicle: { fontSize: type.title, fontWeight: '800', color: colors.text },
  metaRow: { flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: type.body, color: colors.textSoft, fontWeight: '600' },
  contactRow: { flexDirection: 'row', gap: space.sm },
  contactBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 44 },
  contactText: { fontSize: type.body, fontWeight: '700', color: colors.navy },
  strip: { gap: space.sm, paddingVertical: space.lg },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, minHeight: 44, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  stepText: { fontSize: type.small, fontWeight: '700', color: colors.textFaint },
  complaints: { gap: space.sm },
  complaint: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.amberTint, borderRadius: radius.md, padding: space.md },
  complaintText: { fontSize: type.body, fontWeight: '600', color: colors.text, flex: 1 },
  muted: { fontSize: type.body, color: colors.textSoft },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 60 },
  itemBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  kind: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.amberTint, alignItems: 'center', justifyContent: 'center' },
  itemName: { fontSize: type.bodyLg, fontWeight: '700', color: colors.text },
  itemSub: { fontSize: type.small, color: colors.textSoft, fontVariant: ['tabular-nums'] },
  itemAmt: { fontSize: type.bodyLg, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  totals: { gap: space.sm },
  totalLabel: { fontSize: type.bodyLg, fontWeight: '800', color: colors.textSoft },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
