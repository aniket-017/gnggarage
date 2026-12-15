import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JOB_STATUSES, rupees, type AiIntent, type AiResult, type PaymentMode } from '@gng/shared';
import { intentLabel, paymentLabel, statusLabel } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { KeyboardAwareScroll, useEnsureVisible, useKeyboardHeight } from './KeyboardAware';
import { Button, Field, Segmented } from './ui';

/** TextInput that scrolls itself above the keyboard when tapped. */
function SheetInput({ onFocus, ...props }: TextInputProps) {
  const ensureVisible = useEnsureVisible();
  return (
    <TextInput
      {...props}
      onFocus={(e) => {
        ensureVisible();
        onFocus?.(e);
      }}
    />
  );
}

/** Height taken by the sheet's handle, title and buttons (everything except the scroll area). */
const SHEET_CHROME = 250;

type Section = 'vehicle' | 'customer' | 'km' | 'complaints' | 'items' | 'stock' | 'payment' | 'expense' | 'reminder' | 'status';

const SECTIONS: Record<AiIntent, Section[]> = {
  new_job: ['vehicle', 'customer', 'km', 'complaints', 'items'],
  add_complaint: ['complaints', 'km'],
  add_items: ['items'],
  set_status: ['status'],
  make_estimate: [],
  make_bill: ['payment', 'customer'],
  record_payment: ['customer', 'payment'],
  add_stock: ['stock'],
  add_expense: ['expense'],
  set_reminder: ['reminder'],
  find_vehicle: ['vehicle'],
  ask_summary: [],
  unknown: [],
};

const ICONS: Record<AiIntent, keyof typeof Ionicons.glyphMap> = {
  new_job: 'car-sport',
  add_complaint: 'alert-circle',
  add_items: 'construct',
  set_status: 'swap-horizontal',
  make_estimate: 'document-text',
  make_bill: 'receipt',
  record_payment: 'cash',
  add_stock: 'cube',
  add_expense: 'wallet',
  set_reminder: 'alarm',
  find_vehicle: 'search',
  ask_summary: 'stats-chart',
  unknown: 'help-circle',
};

const num = (s: string): number | null => {
  const n = Number(s.replace(/[^\d.]/g, ''));
  return s.trim() === '' || Number.isNaN(n) ? null : n;
};
const str = (n: number | null | undefined) => (n == null ? '' : String(n));

export function ConfirmSheet({
  visible,
  result,
  saving,
  onSave,
  onCancel,
  onRetry,
}: {
  visible: boolean;
  result: AiResult | null;
  saving: boolean;
  onSave: (r: AiResult) => void;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const { t, lang } = useSession();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();
  const [d, setD] = useState<AiResult | null>(result);
  const [newComplaint, setNewComplaint] = useState('');

  useEffect(() => {
    setD(result);
    setNewComplaint('');
  }, [result]);

  if (!d) return null;
  const set = (patch: Partial<AiResult>) => setD({ ...d, ...patch });
  const has = (s: Section) => SECTIONS[d.intent].includes(s);
  const unsure = (field: string) => d.uncertain.some((u) => u === field || u.startsWith(field + '.'));
  const itemsTotal = d.items.reduce((sum, i) => sum + (i.rate ?? 0) * (i.qty || 1), 0);
  // With the keyboard open, shrink the scroll area so the whole sheet fits above the keyboard.
  const scrollMax = keyboardHeight
    ? Math.max(140, windowHeight - keyboardHeight - insets.top - SHEET_CHROME)
    : 520;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.backdrop}>
        {/* padding on both platforms: Android is edge-to-edge, so the window doesn't resize for the keyboard */}
        <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap}>
          <View style={[styles.sheet, { paddingBottom: (keyboardHeight ? 0 : insets.bottom) + space.lg }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={styles.headerIcon}>
                <Ionicons name={ICONS[d.intent]} size={26} color={colors.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.kicker}>{t('checkThis')}</Text>
                <Text style={styles.title}>{intentLabel[lang][d.intent]}</Text>
              </View>
            </View>

            <KeyboardAwareScroll style={{ maxHeight: scrollMax }} contentContainerStyle={{ gap: space.lg, paddingBottom: space.md }}>
              {d.transcript ? (
                <View style={styles.heard}>
                  <Ionicons name="mic" size={16} color={colors.textSoft} />
                  <Text style={styles.heardText}>“{d.transcript}”</Text>
                </View>
              ) : null}

              {has('vehicle') && (
                <>
                  <Field
                    label={t('vehicleNo')}
                    warn={unsure('plate')}
                    value={d.plate ?? ''}
                    autoCapitalize="characters"
                    onChangeText={(v) => set({ plate: v.toUpperCase() })}
                    style={{ fontWeight: '800', letterSpacing: 1.5, fontSize: 22 }}
                  />
                  {d.intent === 'new_job' && (
                    <View style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Field label={t('makeModel')} warn={unsure('make') || unsure('model')} value={[d.make, d.model].filter(Boolean).join(' ')} onChangeText={(v) => {
                          const [make, ...rest] = v.split(' ');
                          set({ make: make || null, model: rest.join(' ') || null });
                        }} />
                      </View>
                    </View>
                  )}
                </>
              )}

              {has('customer') && (
                <View style={styles.row}>
                  <View style={{ flex: 1.2 }}>
                    <Field label={t('customer')} warn={unsure('customerName')} value={d.customerName ?? ''} onChangeText={(v) => set({ customerName: v || null })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label={t('phone')} warn={unsure('customerPhone')} keyboardType="phone-pad" value={d.customerPhone ?? ''} onChangeText={(v) => set({ customerPhone: v || null })} />
                  </View>
                </View>
              )}

              {has('km') && (d.intent === 'new_job' || d.km != null) && (
                <Field label={t('km')} warn={unsure('km')} keyboardType="number-pad" value={str(d.km)} onChangeText={(v) => set({ km: num(v) })} />
              )}

              {has('complaints') && (
                <View style={{ gap: space.sm }}>
                  <Text style={styles.label}>{t('complaints')}</Text>
                  {d.complaints.map((c, i) => (
                    <View key={i} style={styles.pillRow}>
                      <SheetInput
                        value={c}
                        onChangeText={(v) => set({ complaints: d.complaints.map((x, j) => (j === i ? v : x)) })}
                        style={styles.pillInput}
                      />
                      <Pressable hitSlop={12} onPress={() => set({ complaints: d.complaints.filter((_, j) => j !== i) })}>
                        <Ionicons name="close-circle" size={24} color={colors.textFaint} />
                      </Pressable>
                    </View>
                  ))}
                  <View style={styles.pillRow}>
                    <SheetInput
                      placeholder={t('addComplaint')}
                      placeholderTextColor={colors.textFaint}
                      value={newComplaint}
                      onChangeText={setNewComplaint}
                      onSubmitEditing={() => {
                        if (newComplaint.trim()) set({ complaints: [...d.complaints, newComplaint.trim()] });
                        setNewComplaint('');
                      }}
                      style={styles.pillInput}
                    />
                    <Ionicons name="add-circle" size={24} color={colors.amberDark} />
                  </View>
                </View>
              )}

              {has('items') && (
                <View style={{ gap: space.sm }}>
                  <Text style={styles.label}>{t('items')}</Text>
                  {d.items.map((it, i) => {
                    const warnRate = it.rate == null || unsure(`items.${i}.rate`);
                    const update = (patch: Partial<typeof it>) => set({ items: d.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <View key={i} style={styles.itemRow}>
                        <Pressable onPress={() => update({ kind: it.kind === 'part' ? 'labour' : 'part' })} style={[styles.kindTag, it.kind === 'labour' && { backgroundColor: colors.blueTint }]}>
                          <Ionicons name={it.kind === 'part' ? 'cog' : 'hand-left'} size={16} color={it.kind === 'part' ? colors.amberDark : colors.blue} />
                        </Pressable>
                        <SheetInput value={it.name} onChangeText={(v) => update({ name: v })} style={[styles.itemName, unsure(`items.${i}.name`) && styles.warn]} />
                        <SheetInput value={str(it.qty)} keyboardType="decimal-pad" onChangeText={(v) => update({ qty: num(v) ?? 1 })} style={styles.itemQty} />
                        <SheetInput value={str(it.rate)} placeholder="₹" placeholderTextColor={colors.amberDark} keyboardType="number-pad" onChangeText={(v) => update({ rate: num(v) })} style={[styles.itemRate, warnRate && styles.warn]} />
                        <Pressable hitSlop={10} onPress={() => set({ items: d.items.filter((_, j) => j !== i) })}>
                          <Ionicons name="trash-outline" size={20} color={colors.textFaint} />
                        </Pressable>
                      </View>
                    );
                  })}
                  <Pressable onPress={() => set({ items: [...d.items, { kind: 'part', name: '', qty: 1, rate: null }] })} style={styles.addLine}>
                    <Ionicons name="add" size={20} color={colors.amberDark} />
                    <Text style={{ color: colors.amberDark, fontWeight: '700', fontSize: type.body }}>{t('addItem')}</Text>
                  </Pressable>
                  {d.items.length > 0 && (
                    <View style={styles.totalRow}>
                      <Text style={styles.totalLabel}>{t('total')}</Text>
                      <Text style={styles.totalValue}>{rupees(itemsTotal)}</Text>
                    </View>
                  )}
                </View>
              )}

              {has('stock') && (
                <View style={{ gap: space.sm }}>
                  <Text style={styles.label}>{t('stock')}</Text>
                  {d.stock.map((it, i) => {
                    const update = (patch: Partial<typeof it>) => set({ stock: d.stock.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <View key={i} style={styles.itemRow}>
                        <SheetInput value={it.name} onChangeText={(v) => update({ name: v })} style={styles.itemName} />
                        <SheetInput value={str(it.qty)} keyboardType="decimal-pad" onChangeText={(v) => update({ qty: num(v) ?? 0 })} style={styles.itemQty} />
                        <SheetInput value={str(it.buyPrice)} placeholder="₹" keyboardType="number-pad" onChangeText={(v) => update({ buyPrice: num(v) })} style={[styles.itemRate, it.buyPrice == null && styles.warn]} />
                        <Pressable hitSlop={10} onPress={() => set({ stock: d.stock.filter((_, j) => j !== i) })}>
                          <Ionicons name="trash-outline" size={20} color={colors.textFaint} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}

              {has('payment') && (
                <View style={{ gap: space.sm }}>
                  <Field
                    label={d.intent === 'make_bill' ? `${t('paid')} (${t('fullPaid')} = ${t('total')})` : t('amount')}
                    warn={unsure('paymentAmount')}
                    keyboardType="number-pad"
                    value={str(d.paymentAmount)}
                    placeholder={d.intent === 'make_bill' ? t('fullPaid') : '₹'}
                    onChangeText={(v) => set({ paymentAmount: num(v) })}
                  />
                  <Segmented<PaymentMode>
                    value={d.paymentMode ?? 'cash'}
                    onChange={(m) => set({ paymentMode: m })}
                    options={(['cash', 'upi', 'card', 'udhaar'] as PaymentMode[])
                      .filter((m) => d.intent === 'make_bill' || m !== 'udhaar')
                      .map((m) => ({ value: m, label: paymentLabel[lang][m] }))}
                  />
                </View>
              )}

              {has('expense') && (
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Field label={t('amount')} keyboardType="number-pad" value={str(d.expenseAmount)} onChangeText={(v) => set({ expenseAmount: num(v) })} />
                  </View>
                  <View style={{ flex: 1.4 }}>
                    <Field label={t('note')} value={d.expenseNote ?? ''} onChangeText={(v) => set({ expenseNote: v || null })} />
                  </View>
                </View>
              )}

              {has('reminder') && (
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Field label={t('months')} keyboardType="number-pad" value={str(d.reminderMonths)} onChangeText={(v) => set({ reminderMonths: num(v) })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label={t('km')} keyboardType="number-pad" value={str(d.reminderKm)} onChangeText={(v) => set({ reminderKm: num(v) })} />
                  </View>
                </View>
              )}

              {has('status') && (
                <Segmented
                  value={d.status}
                  onChange={(s) => set({ status: s })}
                  options={JOB_STATUSES.map((s) => ({ value: s, label: statusLabel[lang][s] }))}
                />
              )}
            </KeyboardAwareScroll>

            <View style={styles.actions}>
              <Button title={t('tryAgain')} icon="mic" variant="ghost" onPress={onRetry} style={{ flex: 1 }} compact />
              <Button title={t('cancel')} variant="ghost" onPress={onCancel} style={{ flex: 0.8 }} compact />
            </View>
            <Button title={t('save')} icon="checkmark-circle" variant="accent" loading={saving} onPress={() => onSave(d)} style={{ minHeight: 64 }} />
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(14,26,43,0.45)', justifyContent: 'flex-end' },
  sheetWrap: { width: '100%' },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.md,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: type.small, color: colors.textSoft, fontWeight: '600' },
  title: { fontSize: type.title, fontWeight: '800', color: colors.text },
  heard: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.white, borderRadius: radius.md, padding: space.md, alignItems: 'flex-start' },
  heardText: { flex: 1, fontSize: type.body, color: colors.textSoft, fontStyle: 'italic', lineHeight: 22 },
  row: { flexDirection: 'row', gap: space.md },
  label: { fontSize: type.small, fontWeight: '700', color: colors.textSoft, textTransform: 'uppercase', letterSpacing: 0.5 },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, paddingRight: space.md },
  pillInput: { flex: 1, minHeight: 50, paddingHorizontal: space.md, fontSize: type.body, color: colors.text },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white, borderRadius: radius.md, padding: 6, borderWidth: 1.5, borderColor: colors.border },
  kindTag: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.amberTint, alignItems: 'center', justifyContent: 'center' },
  itemName: { flex: 1, minHeight: 44, fontSize: type.body, color: colors.text, paddingHorizontal: 6, borderRadius: 8 },
  itemQty: { width: 44, minHeight: 44, textAlign: 'center', fontSize: type.body, color: colors.text, backgroundColor: colors.bg, borderRadius: 8 },
  itemRate: { width: 76, minHeight: 44, textAlign: 'right', paddingHorizontal: 8, fontSize: type.body, fontWeight: '700', color: colors.text, backgroundColor: colors.bg, borderRadius: 8 },
  warn: { backgroundColor: colors.amberTint, borderWidth: 1.5, borderColor: colors.amber },
  addLine: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: space.sm },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  totalLabel: { fontSize: type.bodyLg, fontWeight: '700', color: colors.textSoft },
  totalValue: { fontSize: type.amount, fontWeight: '800', color: colors.text },
  actions: { flexDirection: 'row', gap: space.sm },
});
