import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase, Trip } from '../../lib/supabase';
import { getUser, ownerKey } from '../../lib/user';
import { tripPeriod, tripStatus, tripTitle } from '../../lib/trips';
import { formatAmount } from '../../lib/format';

export default function ArchiveScreen() {
  const router = useRouter();
  const [trips, setTrips]   = useState<Trip[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const u = await getUser();
    const owner = u ? ownerKey(u) : '';
    const { data, error } = await supabase
      .from('trips').select('*').eq('owner', owner).eq('status', 'closed').order('created_at', { ascending: false });
    if (error) { Alert.alert('Errore', error.message); setLoading(false); return; }
    const tripList = data ?? [];
    setTrips(tripList);
    if (tripList.length > 0) {
      const { data: expData } = await supabase
        .from('expenses').select('trip_id, amount').in('trip_id', tripList.map(t => t.id));
      const t: Record<string, number> = {};
      for (const e of expData ?? []) t[e.trip_id] = (t[e.trip_id] ?? 0) + Number(e.amount);
      setTotals(t);
    }
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#007AFF" />;

  return (
    <View style={styles.container}>
      <FlatList
        data={trips}
        keyExtractor={t => t.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#007AFF" />}
        contentContainerStyle={trips.length === 0 ? styles.emptyContainer : styles.listContent}
        ListHeaderComponent={trips.length > 0 ? (
          <Text style={styles.sectionHeader}>
            {trips.length} {trips.length === 1 ? 'trasferta chiusa' : 'trasferte chiuse'}
          </Text>
        ) : undefined}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="archive-outline" size={64} color="#C7C7CC" />
            <Text style={styles.emptyTitle}>Archivio vuoto</Text>
            <Text style={styles.emptyText}>Le trasferte chiuse appariranno qui.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.7}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.id } })}
          >
            <View style={styles.cardIcon}>
              <Ionicons name="lock-closed" size={20} color="#8E8E93" />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardName} numberOfLines={1}>{tripTitle(item)}</Text>
              <Text style={styles.cardDate}>{tripPeriod(item)} · {tripStatus(item)}</Text>
            </View>
            <View style={styles.cardRight}>
              <Text style={styles.cardTotal}>{formatAmount(totals[item.id] ?? 0)}</Text>
              <Ionicons name="chevron-forward" size={16} color="#C7C7CC" style={{ marginTop: 2 }} />
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: '#F2F2F7' },
  center:         { flex: 1, justifyContent: 'center' },
  listContent:    { paddingBottom: 40 },
  emptyContainer: { flexGrow: 1 },
  sectionHeader:  { fontSize: 13, fontWeight: '600', color: '#8E8E93', textTransform: 'uppercase',
                    letterSpacing: 0.5, marginHorizontal: 20, marginTop: 20, marginBottom: 8 },
  card:           { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
                    marginHorizontal: 16, marginBottom: 1,
                    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  cardIcon:       { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F2F2F7',
                    alignItems: 'center', justifyContent: 'center', margin: 14, marginRight: 0 },
  cardBody:       { flex: 1, paddingVertical: 18, paddingLeft: 14 },
  cardName:       { fontSize: 15, fontWeight: '600', color: '#1C1C1E' },
  cardDate:       { fontSize: 12, color: '#8E8E93', marginTop: 3 },
  cardRight:      { flexDirection: 'row', alignItems: 'center', paddingRight: 14, gap: 4 },
  cardTotal:      { fontSize: 15, fontWeight: '600', color: '#3A3A3C' },
  empty:          { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  emptyTitle:     { fontSize: 20, fontWeight: '700', color: '#1C1C1E', marginTop: 16, marginBottom: 8 },
  emptyText:      { fontSize: 15, color: '#8E8E93', textAlign: 'center' },
});
