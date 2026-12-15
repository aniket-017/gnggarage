import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ReminderRow } from '@gng/shared';
import { Button, Card, Empty, ErrorBanner, Loading, PlateChip, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import type { TKey } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';
import { openWhatsApp } from '@/lib/whatsapp';

const GROUPS: { state: ReminderRow['state']; label: TKey; color: string }[] = [
  { state: 'overdue', label: 'overdue', color: colors.red },
  { state: 'due', label: 'dueSoon', color: colors.amberDark },
  { state: 'upcoming', label: 'upcoming', color: colors.textSoft },
];

/** Who is due for a service, with a WhatsApp button for each. */
export default function Reminders() {
  const { t, lang, refresh } = useSession();
  useScreenContext('reminders');
  const list = useLoad(() => api.reminders());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const locale = lang === 'en' ? 'en-IN' : `${lang}-IN`;
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setErr(null);
    try {
      await fn();
      refresh();
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(null);
    }
  };

  const send = (r: ReminderRow) =>
    act(`send:${r.id}`, async () => {
      const { text, phone } = await api.reminderShare(r.id);
      await openWhatsApp(phone, text);
      await api.reminderSent(r.id);
    });

  const rows = list.data ?? [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: space.lg, paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.reload} />}
    >
      <Stack.Screen options={{ title: t('reminders') }} />
      {err ? <ErrorBanner text={err} /> : null}
      {list.error && !list.data ? <ErrorBanner text={list.error} onRetry={list.reload} /> : null}
      {list.loading ? <Loading /> : null}
      {!list.loading && rows.length === 0 ? <Empty icon="notifications-outline" text={t('noReminders')} /> : null}

      {GROUPS.map((g) => {
        const items = rows.filter((r) => r.state === g.state);
        if (!items.length) return null;
        return (
          <View key={g.state}>
            <SectionTitle>
              {t(g.label)} · {items.length}
            </SectionTitle>
            <View style={{ gap: space.md }}>
              {items.map((r) => (
                <Card key={r.id} style={{ gap: space.md }}>
                  <Pressable onPress={() => router.push(`/vehicle/${r.vehicleId}`)} style={styles.top}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <PlateChip plate={r.plate} />
                      <Text style={styles.vehicle}>{r.vehicleLabel}</Text>
                      {r.customer ? (
                        <Text style={styles.sub}>
                          {r.customer.name}
                          {r.customer.phone ? ` · ${r.customer.phone}` : ''}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={[styles.due, { color: g.color }]}>{day(r.dueOn)}</Text>
                      {r.dueKm ? <Text style={styles.sub}>{t('atKm').replace('{km}', r.dueKm.toLocaleString('en-IN'))}</Text> : null}
                      {r.dueKm && r.estKm ? <Text style={styles.small}>{t('kmNow').replace('{km}', r.estKm.toLocaleString('en-IN'))}</Text> : null}
                    </View>
                  </Pressable>
                  {r.sentAt ? (
                    <View style={styles.sent}>
                      <Ionicons name="checkmark-done" size={16} color={colors.green} />
                      <Text style={[styles.small, { color: colors.green }]}>
                        {t('sentOn')} {day(r.sentAt)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: space.md }}>
                    <Button
                      title={t('sendReminder')}
                      icon="logo-whatsapp"
                      variant="success"
                      compact
                      disabled={!r.customer?.phone}
                      loading={busy === `send:${r.id}`}
                      onPress={() => void send(r)}
                      style={{ flex: 1.4 }}
                    />
                    <Button
                      title={t('markDone')}
                      icon="checkmark"
                      variant="ghost"
                      compact
                      loading={busy === `done:${r.id}`}
                      onPress={() => void act(`done:${r.id}`, () => api.reminderDone(r.id))}
                      style={{ flex: 1 }}
                    />
                  </View>
                </Card>
              ))}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  vehicle: { fontSize: type.bodyLg, fontWeight: '800', color: colors.text },
  sub: { fontSize: type.body, color: colors.textSoft },
  small: { fontSize: type.small, color: colors.textSoft },
  due: { fontSize: type.bodyLg, fontWeight: '800' },
  sent: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.greenTint, borderRadius: radius.pill, alignSelf: 'flex-start', paddingHorizontal: space.md, paddingVertical: 4 },
});
