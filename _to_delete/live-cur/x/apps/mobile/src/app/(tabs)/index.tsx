import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { rupees } from '@gng/shared';
import { Header } from '@/components/Header';
import { JobCard } from '@/components/JobCard';
import { Button, Empty, ErrorBanner, Loading, SectionTitle } from '@/components/ui';
import { getApiUrl, api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';

export default function Today() {
  const { t, garage, lang } = useSession();
  useScreenContext('today');
  const jobs = useLoad(() => api.jobs(true));
  const summary = useLoad(() => api.today());

  const dateText = new Date().toLocaleDateString(lang === 'en' ? 'en-IN' : `${lang}-IN`, { weekday: 'long', day: 'numeric', month: 'long' });
  const offlineText = jobs.error && jobs.data == null ? `${jobs.error}\n${getApiUrl()}` : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={jobs.data ?? []}
        keyExtractor={(j) => j.id}
        refreshControl={<RefreshControl refreshing={jobs.refreshing} onRefresh={() => { void jobs.reload(); void summary.reload(); }} />}
        ListHeaderComponent={
          <>
            <Header title={garage?.name ?? t('appName')} subtitle={dateText} right={{ icon: 'settings-outline', onPress: () => router.push('/settings') }}>
              <View style={styles.stats}>
                <View style={[styles.stat, { flex: 1.3 }]}>
                  <Text style={styles.statLabel}>{t('collectedToday')}</Text>
                  <Text style={styles.statBig}>{rupees(summary.data?.collected ?? 0)}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>{t('udhaar')}</Text>
                  <Text style={[styles.statMid, { color: colors.amber }]}>{rupees(summary.data?.totalUdhaar ?? 0)}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>{t('openJobs')}</Text>
                  <Text style={styles.statMid}>{summary.data?.jobsOpen ?? 0}</Text>
                </View>
              </View>
            </Header>
            <View style={{ paddingHorizontal: space.lg }}>
              {offlineText ? <View style={{ marginTop: space.lg }}><ErrorBanner text={offlineText} onRetry={jobs.reload} /></View> : null}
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
  stat: { flex: 1, backgroundColor: colors.navySoft, borderRadius: radius.md, padding: space.md, gap: 4 },
  statLabel: { color: '#9FAABD', fontSize: type.small, fontWeight: '700' },
  statBig: { color: colors.white, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statMid: { color: colors.white, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 4 },
});
