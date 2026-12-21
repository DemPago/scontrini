import React from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useTrips, TripWithTotals } from '../../lib/useTrips';
import { formatAmount } from '../../lib/format';
import { colors } from '../../lib/theme';
import { Block, EmptyCard, Separator, TripCard } from '../../components/ui';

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
        contentContainerStyle={{ paddingBottom: 56 }}
        keyExtractor={t => t.id}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
        ListHeaderComponent={
          <>
            <Block>
              <Text style={styles.label}>Da inviare</Text>
              <Text style={styles.amount}>{formatAmount(sum(open))}</Text>
              <View style={styles.two}>
                <View>
                  <Text style={styles.label}>{open.length === 1 ? 'Trasferta in corso' : 'Trasferte in corso'}</Text>
                  <Text style={styles.sub}>{open.length}</Text>
                </View>
                <View>
                  <Text style={styles.label}>Inviato nel {year}</Text>
                  <Text style={styles.sub}>{formatAmount(sum(sentThisYear))}</Text>
                </View>
              </View>
            </Block>
            {open.length > 0 && <Separator label="In corso" />}
          </>
        }
        ListEmptyComponent={
          <EmptyCard icon="location-outline" title="Nessuna trasferta in corso"
            text="Crea la prima trasferta, poi aggiungi le spese fotografando gli scontrini.">
            <TouchableOpacity style={styles.createBtn} onPress={() => router.push('/trip/add')}>
              <Text style={styles.createText}>Crea trasferta</Text>
            </TouchableOpacity>
          </EmptyCard>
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
  label:      { fontSize: 13, fontWeight: '700', color: colors.muted },
  amount:     { fontSize: 36, fontWeight: '800', color: colors.ink },
  two:        { flexDirection: 'row', gap: 32, marginTop: 8 },
  sub:        { fontSize: 18, fontWeight: '800', color: colors.ink },
  createBtn:  { minHeight: 48, minWidth: 200, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  createText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
