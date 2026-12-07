import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase, Trip } from '../../lib/supabase';
import { getUser, ownerKey, UserProfile } from '../../lib/user';

export default function TripsScreen() {
  const router = useRouter();
  const [trips, setTrips]   = useState<Trip[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [user, setUser]     = useState<UserProfile | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const u = await getUser();
    setUser(u);
    const owner = u ? ownerKey(u) : '';
    const { data, error } = await supabase
      .from('trips').select('*').eq('owner', owner).eq('status', 'open').order('created_at', { ascending: false });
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

  const deleteTrip = (trip: Trip) => {
    Alert.alert('Elimina trasferta', `Eliminare "${trip.name}" e tutte le sue spese?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: async () => {
          const { data: expenses } = await supabase.from('expenses').select('receipt_path').eq('trip_id', trip.id);
          const paths = (expenses ?? []).map(e => e.receipt_path).filter(Boolean) as string[];
          if (paths.length > 0) await supabase.storage.from('receipts').remove(paths);
          await supabase.from('expenses').delete().eq('trip_id', trip.id);
          await supabase.from('trips').delete().eq('id', trip.id);
          load();
      }},
    ]);
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#007AFF" />;

  return (
    <View style={styles.container}>
      <FlatList
        data={trips}
        keyExtractor={t => t.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#007AFF" />}
        contentContainerStyle={trips.length === 0 ? styles.emptyContainer : styles.listContent}
        ListHeaderComponent={user ? (
          <Text style={styles.sectionHeader}>
            {trips.length === 0 ? '' : `${trips.length} ${trips.length === 1 ? 'trasferta aperta' : 'trasferte aperte'}`}
          </Text>
        ) : undefined}
        ListEmptyComponent={
          <View style={styles.onboarding}>
            <Ionicons name="airplane-outline" size={64} color="#C7C7CC" />
            <Text style={styles.onboardingTitle}>Nessuna trasferta aperta</Text>
            <Text style={styles.onboardingText}>Crea la tua prima trasferta per iniziare a registrare le spese di viaggio.</Text>
            <TouchableOpacity style={styles.onboardingBtn} onPress={() => router.push('/trip/add')}>
              <Text style={styles.onboardingBtnText}>Crea trasferta</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.7}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.id, name: item.name } })}
            onLongPress={() => deleteTrip(item)}
          >
            <View style={styles.cardIcon}>
              <Ionicons name="airplane" size={22} color="#007AFF" />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardName} numberOfLines={1}>{item.name.replace(/_/g, ' ')}</Text>
              <Text style={styles.cardDate}>{item.created_at.split('T')[0].split('-').reverse().join('/')}</Text>
            </View>
            <View style={styles.cardRight}>
              <Text style={styles.cardTotal}>€{(totals[item.id] ?? 0).toFixed(2)}</Text>
              <Ionicons name="chevron-forward" size={16} color="#C7C7CC" style={{ marginTop: 2 }} />
            </View>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity style={styles.fab} onPress={() => router.push('/trip/add')} activeOpacity={0.85}>
        <Ionicons name="add" size={30} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#F2F2F7' },
  center:            { flex: 1, justifyContent: 'center' },
  listContent:       { paddingBottom: 100 },
  emptyContainer:    { flexGrow: 1, paddingBottom: 100 },
  sectionHeader:     { fontSize: 13, fontWeight: '600', color: '#8E8E93', textTransform: 'uppercase',
                       letterSpacing: 0.5, marginHorizontal: 20, marginTop: 20, marginBottom: 8 },
  card:              { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
                       marginHorizontal: 16, marginBottom: 1,
                       shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                       shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  cardIcon:          { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EAF2FF',
                       alignItems: 'center', justifyContent: 'center', margin: 14, marginRight: 0 },
  cardBody:          { flex: 1, paddingVertical: 18, paddingLeft: 14 },
  cardName:          { fontSize: 15, fontWeight: '600', color: '#1C1C1E' },
  cardDate:          { fontSize: 12, color: '#8E8E93', marginTop: 3 },
  cardRight:         { flexDirection: 'row', alignItems: 'center', paddingRight: 14, gap: 4 },
  cardTotal:         { fontSize: 15, fontWeight: '700', color: '#007AFF' },
  onboarding:        { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingTop: 60 },
  onboardingTitle:   { fontSize: 20, fontWeight: '700', color: '#1C1C1E', marginTop: 16, marginBottom: 10 },
  onboardingText:    { fontSize: 15, color: '#8E8E93', textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  onboardingBtn:     { backgroundColor: '#007AFF', borderRadius: 14, paddingHorizontal: 28, paddingVertical: 14 },
  onboardingBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  fab:               { position: 'absolute', bottom: 28, right: 20, width: 56, height: 56, borderRadius: 28,
                       backgroundColor: '#007AFF', alignItems: 'center', justifyContent: 'center',
                       shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8,
                       shadowOffset: { width: 0, height: 4 }, elevation: 6 },
});
