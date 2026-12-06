import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useFocusEffect, useRouter, useNavigation } from 'expo-router';
import { supabase, Trip } from '../lib/supabase';
import { getUser, ownerKey, UserProfile } from '../lib/user';

export default function TripsScreen() {
  const router     = useRouter();
  const navigation = useNavigation();
  const [allTrips, setAllTrips] = useState<Trip[]>([]);
  const [totals, setTotals]     = useState<Record<string, number>>({});
  const [loading, setLoading]   = useState(true);
  const [user, setUser]         = useState<UserProfile | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  const openTrips   = allTrips.filter(t => t.status === 'open');
  const closedTrips = allTrips.filter(t => t.status === 'closed');
  const trips       = showClosed ? allTrips : openTrips;

  useLayoutEffect(() => {
    if (!user) return;
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user.nome[0]}{user.cognome[0]}</Text>
        </View>
      ),
    });
  }, [user]);

  const load = useCallback(async () => {
    setLoading(true);
    const u = await getUser();
    setUser(u);
    const owner = u ? ownerKey(u) : '';
    const { data, error } = await supabase
      .from('trips').select('*').eq('owner', owner).order('created_at', { ascending: false });
    if (error) { Alert.alert('Errore', error.message); setLoading(false); return; }
    const tripList = data ?? [];
    setAllTrips(tripList);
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
        ListHeaderComponent={user ? (
          <View style={styles.greeting}>
            <View>
              <Text style={styles.greetingHello}>Ciao, {user.nome} 👋</Text>
              <Text style={styles.greetingCount}>
                {openTrips.length === 0 ? 'Nessuna trasferta aperta'
                  : `${openTrips.length} ${openTrips.length === 1 ? 'aperta' : 'aperte'}${closedTrips.length > 0 ? ` · ${closedTrips.length} ${closedTrips.length === 1 ? 'chiusa' : 'chiuse'}` : ''}`}
              </Text>
            </View>
            {closedTrips.length > 0 && (
              <TouchableOpacity style={styles.toggleBtn} onPress={() => setShowClosed(v => !v)}>
                <Text style={styles.toggleText}>{showClosed ? 'Nascondi chiuse' : `🔒 ${closedTrips.length}`}</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : undefined}
        ListEmptyComponent={allTrips.length === 0 ? (
          <View style={styles.onboarding}>
            <Text style={styles.onboardingEmoji}>✈️</Text>
            <Text style={styles.onboardingTitle}>Nessuna trasferta</Text>
            <Text style={styles.onboardingText}>Crea la prima trasferta per iniziare a registrare le spese di viaggio.</Text>
            <TouchableOpacity style={styles.onboardingBtn} onPress={() => router.push('/trip/add')}>
              <Text style={styles.onboardingBtnText}>+ Crea trasferta</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={styles.empty}>Nessuna trasferta aperta.</Text>
        )}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.75}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.id, name: item.name } })}
            onLongPress={() => deleteTrip(item)}
          >
            <View style={[styles.cardAccent, item.status === 'closed' && styles.cardAccentClosed]} />
            <Text style={styles.cardEmoji}>{item.status === 'closed' ? '🔒' : '✈️'}</Text>
            <View style={styles.cardBody}>
              <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.cardDate}>{item.created_at.split('T')[0]}</Text>
            </View>
            <View style={styles.cardRight}>
              <Text style={[styles.cardTotal, item.status === 'closed' && styles.cardTotalClosed]}>
                €{(totals[item.id] ?? 0).toFixed(2)}
              </Text>
              {item.status === 'open' && <View style={styles.openDot} />}
            </View>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity style={styles.fab} onPress={() => router.push('/trip/add')} activeOpacity={0.85}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#F2F2F7' },
  center:            { flex: 1, justifyContent: 'center' },
  greeting:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  greetingHello:     { fontSize: 22, fontWeight: '700', color: '#1C1C1E' },
  greetingCount:     { fontSize: 13, color: '#8E8E93', marginTop: 2 },
  toggleBtn:         { backgroundColor: '#E8E8ED', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  toggleText:        { fontSize: 13, color: '#3A3A3C', fontWeight: '600' },
  avatar:            { width: 34, height: 34, borderRadius: 17, backgroundColor: '#007AFF', alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  avatarText:        { color: '#fff', fontSize: 13, fontWeight: '700' },
  card:              { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 10, borderRadius: 16, overflow: 'hidden',
                       shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 6, elevation: 2 },
  cardAccent:        { width: 4, alignSelf: 'stretch', backgroundColor: '#007AFF' },
  cardAccentClosed:  { backgroundColor: '#C7C7CC' },
  cardEmoji:         { fontSize: 26, marginLeft: 14, marginRight: 10 },
  cardBody:          { flex: 1, paddingVertical: 16 },
  cardName:          { fontSize: 15, fontWeight: '600', color: '#1C1C1E' },
  cardDate:          { fontSize: 12, color: '#8E8E93', marginTop: 3 },
  cardRight:         { alignItems: 'flex-end', paddingRight: 16, gap: 4 },
  cardTotal:         { fontSize: 17, fontWeight: '700', color: '#007AFF' },
  cardTotalClosed:   { color: '#8E8E93' },
  openDot:           { width: 7, height: 7, borderRadius: 4, backgroundColor: '#34C759' },
  empty:             { textAlign: 'center', color: '#aaa', marginTop: 40, lineHeight: 24 },
  onboarding:        { alignItems: 'center', paddingTop: 80, paddingHorizontal: 32 },
  onboardingEmoji:   { fontSize: 72, marginBottom: 16 },
  onboardingTitle:   { fontSize: 24, fontWeight: '700', color: '#1C1C1E', marginBottom: 10 },
  onboardingText:    { fontSize: 15, color: '#8E8E93', textAlign: 'center', lineHeight: 22, marginBottom: 36 },
  onboardingBtn:     { backgroundColor: '#007AFF', borderRadius: 14, paddingHorizontal: 32, paddingVertical: 15 },
  onboardingBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  fab:               { position: 'absolute', bottom: 32, right: 20, width: 58, height: 58, borderRadius: 29, backgroundColor: '#007AFF', alignItems: 'center', justifyContent: 'center',
                       shadowColor: '#007AFF', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  fabText:           { color: '#fff', fontSize: 28, lineHeight: 32 },
});
