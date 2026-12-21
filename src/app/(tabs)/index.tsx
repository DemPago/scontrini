import React from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useTrips, TripWithTotals } from '../../lib/useTrips';
import { formatAmount } from '../../lib/format';
import { colors } from '../../lib/theme';
import { TripCard } from '../../components/ui';

const sum = (trips: TripWithTotals[]) => trips.reduce((s, t) => s + t.total, 0);

export default function TripsScreen() {
  const router = useRouter();
  const { trips, loading, load } = useTrips();

  const open = trips.filter(t => t.status === 'open');
  const year = new Date().getFullYear();
  const sentThisYear = trips.filter(t => t.status === 'closed' && t.year === year);

  if (loading) return <ActivityIndicator style={styles.center} size="large" color={colors.primary} />;

  return (
    <View style={styles.container}>
      <FlatList
        data={open}
        keyExtractor={t => t.id}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
        ListHeaderComponent={
          <>
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>Da inviare</Text>
              <Text style={styles.heroAmount}>{formatAmount(sum(open))}</Text>
              <Text style={styles.heroLabel}>{open.length} {open.length === 1 ? 'trasferta in corso' : 'trasferte in corso'}</Text>
              <View style={styles.heroRow}>
                <Text style={styles.heroLabel}>Inviato nel {year}</Text>
                <Text style={styles.heroSent}>{formatAmount(sum(sentThisYear))}</Text>
              </View>
            </View>
            <View style={styles.sectionRow}>
              <Text style={styles.section}>In corso</Text>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>Nessuna trasferta in corso.{'\n'}Ogni spesa sta in una trasferta: creane una per iniziare.</Text>
            <TouchableOpacity style={styles.createBtn} onPress={() => router.push('/trip/add')}>
              <Text style={styles.createText}>Crea trasferta</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TripCard
            trip={item} total={item.total} count={item.count}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.id } })}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: colors.bg },
  center:     { flex: 1, justifyContent: 'center' },
  hero:       { margin: 16, marginBottom: 4, backgroundColor: colors.primary, borderRadius: 24, padding: 20, gap: 2 },
  heroLabel:  { color: colors.primaryMuted, fontSize: 14, fontWeight: '600' },
  heroAmount: { color: '#fff', fontSize: 44, fontWeight: '800' },
  heroRow:    { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 12,
                borderTopWidth: 1, borderTopColor: '#3F7F84' },
  heroSent:   { color: '#fff', fontSize: 16, fontWeight: '800' },
  sectionRow: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  section:    { fontSize: 15, fontWeight: '800', color: colors.ink },
  emptyBox:   { alignItems: 'center', marginTop: 24, paddingHorizontal: 32, gap: 20 },
  empty:      { textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22 },
  createBtn:  { minHeight: 52, minWidth: 220, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  createText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
