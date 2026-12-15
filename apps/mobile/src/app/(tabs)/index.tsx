import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { rupees } from '@gng/shared';
import { Header } from '@/components/Header';
import { JobCard } from '@/components/JobCard';
import { Button, Empty, ErrorBanner, Loading, SectionTitle } from '@/components/ui';
import { getApiUrl, api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cardShadow, colors, font, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';

export default function Today() {
  const { t, garage, lang } = useSession();
  useScreenContext('today');
  const jobs = useLoad(() => api.jobs(true));
  const summary = useLoad(() => api.today());
  const reminders = useLoad(() => api.reminders());
  const dueCount = (reminders.data ?? []).filter((r) => r.state !== 'upcoming' && !r.sentAt).length;

  const dateText = new Date().toLocaleDateString(lang === 'en' ? 'en-IN' : `${lang}-IN`, { weekday: 'long', day: 'numeric', month: 'long' });
  const offlineText = jobs.error && jobs.data == null ? `${jobs.error}\n${getApiUrl()}` : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={jobs.data ?? []}
        keyExtractor={(j) => j.id}
        refreshControl={<RefreshControl refreshing={jobs.refreshing} onRefresh={() => { void jobs.reload(); void summary.reload(); void reminders.reload(); }} />}
        ListHeaderComponent={
          <>
            <Header title={garage?.name ?? t('appName')} subtitle={dateText} right={{ icon: 'settings-outline', onPress: () => router.push('/settings') }}>
              <View style={styles.stats}>
                <View style={[styles.stat, { flex: 1.3 }]}>
                  <View style={styles.statHead}>
                    <Ionicons name="cash-outline" size={15} color={colors.green} />
                    <Text style={styles.statLabel} numberOfLines={1}>{t('collectedToday')}</Text>
                  </View>
                  <Text style={styles.statBig}>{rupees(summary.data?.collected ?? 0)}</Text>
                </View>
                <View style={styles.stat}>
                  <View style={styles.statHead}>
                    <Ionicons name="time-outline" size={15} color={colors.amber} />
                    <Text style={styles.statLabel} numberOfLines={1}>{t('udhaar')}</Text>
                  </View>
                  <Text style={[styles.statMid, { color: colors.amber }]}>{rupees(summary.data?.totalUdhaar ?? 0)}</Text>
                </View>
                <View style={styles.stat}>
                  <View style={styles.statHead}>
                    <Ionicons name="construct-outline" size={15} color={colors.navyMuted} />
                    <Text style={styles.statLabel} numberOfLines={1}>{t('openJobs')}</Text>
                  </View>
                  <Text style={styles.statMid}>{summary.data?.jobsOpen ?? 0}</Text>
                </View>
              </View>
            </Header>
            <View style={{ paddingHorizontal: space.lg }}>
              {offlineText ? <View style={{ marginTop: space.lg }}><ErrorBanner text={offlineText} onRetry={jobs.reload} /></View> : null}
              {reminders.data?.length ? (
                <Pressable
                  onPress={() => router.push('/reminders')}
                  style={({ pressed }) => [styles.remind, dueCount > 0 && styles.remindDue, pressed && { opacity: 0.9 }]}
                >
                  <View style={[styles.remindIcon, dueCount > 0 && { backgroundColor: colors.amber }]}>
                    <Ionicons name={dueCount > 0 ? 'notifications' : 'notifications-outline'} size={20} color={colors.navy} />
                  </View>
                  <Text style={[styles.remindText, dueCount > 0 && { color: colors.navy }]}>
                    {dueCount > 0 ? t('remindersDue').replace('{n}', String(dueCount)) : t('reminders')}
                  </Text>
                  <Ionicons name="chevron-forward" size={20} color={colors.textSoft} />
                </Pressable>
              ) : null}
              <SectionTitle right={<Button title={t('newJobManual')} icon="add-circle-outline" variant="ghost" compact onPress={() => router.push('/new-job')} />}>
                {t('openJobs')}
              </SectionTitle>
              {jobs.loading ? <Loading /> : null}
            </View>
          </>
        }
        ListEmptyComponent={!jobs.loading && !jobs.error ? <Empty icon="mic" text={t('noJobs')} /> : undefined}
        renderItem={({ item }) => <View style={{ paddingHorizontal: space.lg }}><JobCard job={item} /></View>}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        contentContainerStyle={{ paddingBottom: 180 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, backgroundColor: colors.navyTile, borderWidth: 1, borderColor: colors.navyLine, borderRadius: radius.md, padding: space.md, gap: 6 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statLabel: { flexShrink: 1, color: colors.navyMuted, fontSize: type.small, ...font.semibold },
  statBig: { color: colors.white, fontSize: 26, ...font.heavy, fontVariant: ['tabular-nums'] },
  remind: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg, backgroundColor: colors.white, borderRadius: radius.lg, paddingHorizontal: space.md, minHeight: 60, ...cardShadow },
  remindDue: { backgroundColor: colors.amberTint },
  remindIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  remindText: { flex: 1, fontSize: type.body, ...font.bold, color: colors.textSoft },
  statMid: { color: colors.white, fontSize: 22, ...font.heavy, fontVariant: ['tabular-nums'], marginTop: 2 },
});
