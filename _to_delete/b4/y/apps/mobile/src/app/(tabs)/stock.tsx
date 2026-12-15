import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { rupees } from '@gng/shared';
import { FormModal } from '@/components/FormModal';
import { Header } from '@/components/Header';
import { useCommand } from '@/components/command';
import { Button, Card, ErrorBanner, Field, Loading } from '@/components/ui';
import { api, type StockRow } from '@/lib/api';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';

export default function Stock() {
  const { t, refresh, garage } = useSession();
  const { takePhoto } = useCommand();
  useScreenContext('stock');
  const list = useLoad(() => api.stock());
  // edit: an existing item; 'new': the manual add form; null: closed.
  const [edit, setEdit] = useState<StockRow | 'new' | null>(null);
  const [form, setForm] = useState({ name: '', qty: '', sellPrice: '', buyPrice: '', aliases: '', gstRate: '', hsn: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = (r: StockRow) => {
    setEdit(r);
    setErr(null);
    setForm({ name: r.name, qty: String(r.qty), sellPrice: String(r.sellPrice), buyPrice: String(r.buyPrice), aliases: r.aliases.join(', '), gstRate: String(r.gstRate), hsn: r.hsn ?? '' });
  };

  const openNew = () => {
    setEdit('new');
    setErr(null);
    setForm({ name: '', qty: '1', sellPrice: '', buyPrice: '', aliases: '', gstRate: '', hsn: '' });
  };

  const isNew = edit === 'new';
  // Adding a name that is already in stock adds to its quantity (same as a supplier bill).
  const existing = isNew && form.name.trim() ? list.data?.find((r) => r.name.toLowerCase() === form.name.trim().toLowerCase()) : undefined;
  const num = (v: string) => (v.trim() ? Math.round(Number(v) || 0) : null);

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    setErr(null);
    const aliases = form.aliases.split(',').map((a) => a.trim()).filter(Boolean);
    const gst = garage?.gstin ? { gstRate: Math.min(40, Math.round(Number(form.gstRate) || 0)), hsn: form.hsn.trim() || null } : {};
    try {
      if (edit === 'new') {
        const { id } = await api.addStock({
          name: form.name.trim(),
          qty: Number(form.qty.replace(',', '.')) || 0,
          buyPrice: num(form.buyPrice),
          sellPrice: num(form.sellPrice),
          aliases,
        });
        if (garage?.gstin && (form.gstRate.trim() || form.hsn.trim())) await api.updateStock(id, gst);
      } else {
        await api.updateStock(edit.id, {
          name: form.name.trim() || edit.name,
          qty: Number(form.qty.replace(',', '.')) || 0,
          sellPrice: Math.round(Number(form.sellPrice) || 0),
          buyPrice: Math.round(Number(form.buyPrice) || 0),
          aliases,
          ...gst,
        });
      }
      setEdit(null);
      refresh();
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  const lowCount = list.data?.filter((r) => r.low).length ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={t('stock')} subtitle={lowCount ? `${lowCount} ${t('lowStock')}` : undefined}>
        <View style={{ gap: space.sm }}>
          <Text style={styles.headLabel}>{t('addStockPhoto')}</Text>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Button title={t('camera2')} icon="camera" variant="accent" onPress={() => void takePhoto('camera')} style={{ flex: 1 }} />
            <Button title={t('gallery')} icon="images" variant="accent" onPress={() => void takePhoto('gallery')} style={{ flex: 1 }} />
          </View>
        </View>
      </Header>
      {list.error && list.data == null ? <View style={{ padding: space.lg }}><ErrorBanner text={list.error} onRetry={list.reload} /></View> : null}
      {list.loading ? <Loading /> : null}
      <FlatList
        data={list.data ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 180 }}
        ListHeaderComponent={
          <Button title={t('addStockItem')} icon="add-circle-outline" variant="ghost" onPress={openNew} style={{ marginBottom: space.xs }} />
        }
        renderItem={({ item }) => (
          <Card onPress={() => open(item)} style={styles.row}>
            <View style={[styles.qty, item.low && { backgroundColor: colors.redTint }]}>
              <Text style={[styles.qtyText, item.low && { color: colors.red }]}>{item.qty}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              {item.aliases.length ? <Text style={styles.aliases} numberOfLines={1}>{item.aliases.join(' · ')}</Text> : null}
            </View>
            <Text style={[styles.price, !item.sellPrice && { color: colors.amberDark }]}>{item.sellPrice ? rupees(item.sellPrice) : '₹ ?'}</Text>
            <Ionicons name="create-outline" size={20} color={colors.textFaint} />
          </Card>
        )}
      />
      <FormModal visible={!!edit} title={isNew ? t('newStockItem') : edit ? edit.name : ''} onClose={() => setEdit(null)}>
        {err ? <ErrorBanner text={err} /> : null}
        <Field label={t('partName')} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="Engine oil 1L" />
        {existing ? <Text style={styles.note}>{t('stockExists')} ({existing.qty})</Text> : null}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}><Field label={t('qty')} keyboardType="decimal-pad" value={form.qty} onChangeText={(v) => setForm({ ...form, qty: v })} /></View>
          <View style={{ flex: 1 }}><Field label={t('sellPrice')} keyboardType="number-pad" value={form.sellPrice} onChangeText={(v) => setForm({ ...form, sellPrice: v })} /></View>
          <View style={{ flex: 1 }}><Field label={t('buyPrice')} keyboardType="number-pad" value={form.buyPrice} onChangeText={(v) => setForm({ ...form, buyPrice: v })} /></View>
        </View>
        {garage?.gstin ? (
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}><Field label={t('gstRate')} keyboardType="number-pad" value={form.gstRate} onChangeText={(v) => setForm({ ...form, gstRate: v.replace(/\D/g, '') })} placeholder="18" /></View>
            <View style={{ flex: 1.6 }}><Field label={t('hsn')} keyboardType="number-pad" value={form.hsn} onChangeText={(v) => setForm({ ...form, hsn: v.replace(/\D/g, '') })} placeholder="8708" /></View>
          </View>
        ) : null}
        <Field label={t('aliasesLabel')} value={form.aliases} onChangeText={(v) => setForm({ ...form, aliases: v })} placeholder="patti, brake patti" />
        <Button title={isNew ? t('add') : t('save')} icon="checkmark-circle" variant="accent" loading={busy} disabled={!form.name.trim()} onPress={save} />
      </FormModal>
    </View>
  );
}

const styles = StyleSheet.create({
  headLabel: { fontSize: type.small, fontWeight: '700', color: 'rgba(255,255,255,0.75)' },
  note: { fontSize: type.small, color: colors.amberDark, fontWeight: '700', marginTop: -space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  qty: { minWidth: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  qtyText: { fontSize: type.bodyLg, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  name: { fontSize: type.bodyLg, fontWeight: '700', color: colors.text },
  aliases: { fontSize: type.small, color: colors.textFaint },
  price: { fontSize: type.bodyLg, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
});
