import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { Header } from '@/components/Header';
import { useCommand } from '@/components/command';
import { Button, Card, Empty, ErrorBanner, Loading, PlateChip } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors, font, radius, space, touch, type } from '@/lib/theme';
import { useLoad, useScreenContext } from '@/lib/useLoad';

export default function Vehicles() {
  const { t } = useSession();
  const { takePhoto } = useCommand();
  useScreenContext('vehicles');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQuery(q), 300);
    return () => clearTimeout(id);
  }, [q]);
  const list = useLoad(() => api.vehicles(query), [query]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={t('vehicles')}>
        <View style={styles.search}>
          <Ionicons name="search" size={22} color={colors.textFaint} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('searchVehicles')}
            placeholderTextColor={colors.textFaint}
            autoCapitalize="characters"
            style={styles.searchInput}
          />
        </View>
        <Button title={t('photoPlate')} icon="camera" variant="accent" onPress={() => void takePhoto()} />
      </Header>
      {list.error && list.data == null ? <View style={{ padding: space.lg }}><ErrorBanner text={list.error} onRetry={list.reload} /></View> : null}
      {list.loading ? <Loading /> : null}
      <FlatList
        data={list.data ?? []}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 180 }}
        ListEmptyComponent={!list.loading && !list.error ? <Empty icon="car-sport-outline" text={t('nothingFound')} /> : undefined}
        renderItem={({ item }) => (
          <Card onPress={() => router.push(`/vehicle/${item.id}`)} style={styles.row}>
            <View style={{ flex: 1, gap: 6 }}>
              <PlateChip plate={item.plate} />
              <Text style={styles.vehicle}>{[item.make, item.model].filter(Boolean).join(' ') || item.type}</Text>
              {item.customer ? (
                <Text style={styles.customer}>
                  {item.customer.name}
                  {item.customer.phone ? `  ·  ${item.customer.phone}` : ''}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={22} color={colors.textFaint} />
          </Card>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.white, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: touch.min },
  searchInput: { flex: 1, fontSize: type.bodyLg, color: colors.text, minHeight: touch.min },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  vehicle: { fontSize: type.bodyLg, ...font.bold, color: colors.text },
  customer: { fontSize: type.body, color: colors.textSoft },
});
