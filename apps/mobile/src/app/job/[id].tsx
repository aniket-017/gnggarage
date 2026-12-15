import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JOB_STATUSES, rupees, type ItemKind, type JobItem, type JobStatus, type PaymentMode } from '@gng/shared';
import { FormModal } from '@/components/FormModal';
import { JobPhotos } from '@/components/JobPhotos';
import { MicDock } from '@/components/MicDock';
import { Button, Card, ErrorBanner, Field, Loading, Money, PlateChip, SectionTitle, Segmented, StatusChip } from '@/components/ui';
import { api } from '@/lib/api';
import { paymentLabel, statusLabel } from '@/lib/i18n';
import { openPdf, sharePdf } from '@/lib/pdf';
import { errorText, useSession } from '@/lib/session';
import { cardShadow, colors, font, radius, space, type } from '@/lib/theme';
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
  const [addOpen, setAddOpen] = useState(false);
  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [addForm, setAddForm] = useState<{ kind: ItemKind; name: string; qty: string; rate: string }>({ kind: 'part', name: '', qty: '1', rate: '' });
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [complaintText, setComplaintText] = useState('');
  const stock = useLoad(() => api.stock());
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
  const q = addForm.name.trim().toLowerCase();
  const stockMatches = (stock.data ?? [])
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.aliases.some((a) => a.toLowerCase().includes(q)))
    .slice(0, 12);
  const addTotal = (Number(addForm.qty.replace(',', '.')) || 1) * (Number(addForm.rate) || 0);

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
        <ScrollView
          ref={stripRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
          onContentSizeChange={() => {
            // Bring the current step into view.
            const idx = STRIP.indexOf(d.status === 'closed' ? 'billed' : d.status);
            stripRef.current?.scrollTo({ x: Math.max(0, idx - 1) * 118, animated: false });
          }}
        >
          {STRIP.map((s, i) => {
            const idx = STRIP.indexOf(d.status === 'closed' ? 'billed' : d.status);
            const done = i <= idx;
            const current = s === d.status;
            return (
              <Pressable
                key={s}
                disabled={locked || s === 'billed'}
                onPress={() => run('status', () => api.setStatus(id, s))}
                style={[styles.step, done && !current && styles.stepDone, current && styles.stepNow]}
                accessibilityState={{ selected: current }}
              >
                <Ionicons
                  name={current ? 'radio-button-on' : done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={16}
                  color={current ? colors.amber : done ? colors.green : colors.textFaint}
                />
                <Text style={[styles.stepText, done && !current && { color: colors.green }, current && { color: colors.white }]}>{statusLabel[lang][s]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <SectionTitle
          right={
            !locked ? (
              <Button title={t('add')} icon="add-circle-outline" variant="ghost" compact onPress={() => { setComplaintText(''); setErr(null); setComplaintOpen(true); }} />
            ) : undefined
          }
        >
          {t('complaints')}
        </SectionTitle>
        <View style={styles.complaints}>
          {d.complaints.length === 0 ? <Text style={styles.muted}>—</Text> : null}
          {d.complaints.map((c, i) => (
            <View key={i} style={styles.complaint}>
              <Ionicons name="alert-circle" size={16} color={colors.amberDark} />
              <Text style={styles.complaintText}>{c}</Text>
              {!locked ? (
                <Pressable
                  hitSlop={12}
                  accessibilityLabel="Remove"
                  onPress={() => run('complaint', () => api.updateComplaints(id, d.complaints.filter((_, j) => j !== i)))}
                >
                  <Ionicons name="close-circle" size={22} color={colors.textFaint} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>

        <JobPhotos
          job={d}
          onError={setErr}
          onChanged={() => {
            void job.reload();
            refresh();
          }}
        />

        <SectionTitle
          right={
            !locked ? (
              <Button
                title={t('add')}
                icon="add-circle-outline"
                variant="ghost"
                compact
                onPress={() => {
                  setAddForm({ kind: 'part', name: '', qty: '1', rate: '' });
                  setErr(null);
                  setAddOpen(true);
                  void stock.reload();
                }}
              />
            ) : undefined
          }
        >
          {t('items')}
        </SectionTitle>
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
                <Text style={[styles.muted, { color: colors.green, ...font.bold }]}>{rupees(d.invoice.paid)}</Text>
              </View>
              {due > 0 ? (
                <View style={styles.rowBetween}>
                  <Text style={[styles.muted, { color: colors.amberDark }]}>{t('due')}</Text>
                  <Text style={{ color: colors.amberDark, ...font.heavy, fontSize: type.bodyLg }}>{rupees(due)}</Text>
                </View>
              ) : null}
            </>
          ) : null}
          {d.items.length ? (
            <View style={styles.pdfRow}>
              <Button
                title={t('pdf')}
                icon="document-text-outline"
                variant="ghost"
                compact
                onPress={() => void openPdf(d.pdf.bill ?? d.pdf.estimate)}
                style={{ flex: 1 }}
              />
              <Button
                title={t('sharePdf')}
                icon="share-social-outline"
                variant="ghost"
                compact
                loading={busy === 'pdf'}
                onPress={() =>
                  void run('pdf', () =>
                    sharePdf(
                      d.pdf.bill ?? d.pdf.estimate,
                      d.invoice ? `Bill-${d.invoice.number}.pdf` : `Estimate-${d.number}-${d.vehicle.plate}.pdf`,
                    ),
                  )
                }
                style={{ flex: 1 }}
              />
            </View>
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
          <View style={{ flex: 1.4 }}><Field label={t('rate')} keyboardType="number-pad" value={itemForm.rate} onChangeText={(v) => setItemForm({ ...itemForm, rate: v })} style={{ ...font.heavy }} /></View>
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

      <FormModal visible={addOpen} title={t('addLine')} onClose={() => setAddOpen(false)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Segmented<ItemKind>
          value={addForm.kind}
          onChange={(k) => setAddForm({ ...addForm, kind: k })}
          options={[
            { value: 'part', label: t('part') },
            { value: 'labour', label: t('labour') },
          ]}
        />
        <Field
          label={t('itemName')}
          value={addForm.name}
          onChangeText={(v) => setAddForm({ ...addForm, name: v })}
          placeholder={addForm.kind === 'part' ? 'Brake shoe' : 'Service labour'}
        />
        {addForm.kind === 'part' && stockMatches.length ? (
          <View style={{ gap: space.sm }}>
            <Text style={styles.small}>{t('fromStock')}</Text>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {stockMatches.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => setAddForm({ ...addForm, name: r.name, rate: r.sellPrice ? String(r.sellPrice) : addForm.rate })}
                  style={[styles.stockChip, addForm.name === r.name && { borderColor: colors.navy, borderWidth: 2 }]}
                >
                  <Text style={styles.stockChipName}>{r.name}</Text>
                  <Text style={[styles.small, r.low && { color: colors.red }]}>
                    {r.sellPrice ? rupees(r.sellPrice) : '₹ ?'} · {r.qty} {t('inStock')}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field label={t('qty')} keyboardType="decimal-pad" value={addForm.qty} onChangeText={(v) => setAddForm({ ...addForm, qty: v })} />
          </View>
          <View style={{ flex: 1.4 }}>
            <Field label={t('rate')} keyboardType="number-pad" value={addForm.rate} onChangeText={(v) => setAddForm({ ...addForm, rate: v.replace(/[^0-9]/g, '') })} style={{ ...font.heavy }} placeholder="₹" />
          </View>
        </View>
        <Button
          title={addTotal ? `${t('add')} · ${rupees(addTotal)}` : t('add')}
          icon="add-circle"
          variant="accent"
          loading={busy === 'add'}
          disabled={!addForm.name.trim()}
          onPress={async () => {
            const qty = Number(addForm.qty.replace(',', '.'));
            const ok = await run('add', () =>
              api.addItems(id, [
                {
                  kind: addForm.kind,
                  name: addForm.name.trim(),
                  qty: qty > 0 ? qty : 1,
                  // Blank rate: the server uses the stock price if the part is in stock.
                  rate: addForm.rate ? Math.round(Number(addForm.rate)) : null,
                },
              ]),
            );
            if (ok) setAddOpen(false);
          }}
        />
      </FormModal>

      <FormModal visible={complaintOpen} title={t('addComplaint')} onClose={() => setComplaintOpen(false)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Field label={t('complaints')} value={complaintText} onChangeText={setComplaintText} placeholder={t('complaintPh')} multiline style={{ minHeight: 64, paddingTop: 14 }} />
        <Button
          title={t('add')}
          icon="add-circle"
          variant="accent"
          loading={busy === 'complaint-add'}
          disabled={!complaintText.trim()}
          onPress={async () => {
            const extra = complaintText.split(/[,\n]/).map((c) => c.trim()).filter(Boolean);
            const ok = await run('complaint-add', () => api.updateComplaints(id, [...d.complaints, ...extra]));
            if (ok) setComplaintOpen(false);
          }}
        />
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
          <Field label={t('paid')} keyboardType="number-pad" value={billAmount} onChangeText={setBillAmount} style={{ fontSize: 24, ...font.heavy }} />
        ) : null}
        {billMode !== 'udhaar' && Number(billAmount) < d.totals.total ? (
          <Text style={{ color: colors.amberDark, ...font.bold, fontSize: type.body }}>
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
  vehicle: { fontSize: type.title, ...font.heavy, color: colors.text },
  metaRow: { flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: type.body, color: colors.textSoft, ...font.semibold },
  contactRow: { flexDirection: 'row', gap: space.sm },
  contactBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 44 },
  contactText: { fontSize: type.body, ...font.bold, color: colors.navy },
  strip: { gap: space.sm, paddingVertical: space.lg },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, minHeight: 44, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  stepDone: { backgroundColor: colors.greenTint, borderColor: colors.greenTint },
  stepNow: { backgroundColor: colors.navy, borderColor: colors.navy, ...cardShadow },
  stepText: { fontSize: type.small, ...font.bold, color: colors.textFaint },
  complaints: { gap: space.sm },
  complaint: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.amberTint, borderRadius: radius.md, padding: space.md },
  complaintText: { fontSize: type.body, ...font.semibold, color: colors.text, flex: 1 },
  muted: { fontSize: type.body, color: colors.textSoft },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 60 },
  itemBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  kind: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.amberTint, alignItems: 'center', justifyContent: 'center' },
  itemName: { fontSize: type.bodyLg, ...font.bold, color: colors.text },
  itemSub: { fontSize: type.small, color: colors.textSoft, fontVariant: ['tabular-nums'] },
  itemAmt: { fontSize: type.bodyLg, ...font.heavy, color: colors.text, fontVariant: ['tabular-nums'] },
  totals: { gap: space.sm },
  pdfRow: { flexDirection: 'row', gap: space.sm, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
  small: { fontSize: type.small, color: colors.textSoft },
  stockChip: { backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 56, justifyContent: 'center', maxWidth: 200 },
  stockChipName: { fontSize: type.body, ...font.bold, color: colors.text },
  totalLabel: { fontSize: type.bodyLg, ...font.heavy, color: colors.textSoft },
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
