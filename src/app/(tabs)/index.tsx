import React from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTrips, TripWithTotals } from '../../lib/useTrips';
import { deleteTrip, tripTitle } from '../../lib/trips';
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

  const confirmDelete = (trip: TripWithTotals) => {
    Alert.alert('Elimina trasferta', `Eliminare "${tripTitle(trip)}" e tutte le sue spese?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: async () => {
          await deleteTrip(trip).catch(() => Alert.alert('Errore', 'Trasferta non eliminata. Riprova.'));
          load();
      } },
    ]);
  };

  // Il gesto principale: si scatta subito, la trasferta si sceglie dopo.
  const snap = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permesso negato', 'Abilita la fotocamera nelle impostazioni del telefono.'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] });
    if (!result.canceled) router.push({ pathname: '/expense/add', params: { photoUri: result.assets[0].uri } });
  };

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
              <TouchableOpacity style={styles.newBtn} onPress={() => router.push('/trip/add')}>
                <Text style={styles.newText}>+ Trasferta</Text>
              </TouchableOpacity>
            </View>
          </>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>Nessuna trasferta in corso.{'\n'}Creane una o scatta il primo scontrino.</Text>
        }
        renderItem={({ item }) => (
          <TripCard
            trip={item} total={item.total} count={item.count}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.id } })}
            onLongPress={() => confirmDelete(item)}
          />
        )}
      />
      <TouchableOpacity style={styles.snapBtn} onPress={snap} activeOpacity={0.85}>
        <Ionicons name="camera" size={22} color="#fff" />
        <Text style={styles.snapText}>Scatta scontrino</Text>
      </TouchableOpacity>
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
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  section:    { fontSize: 15, fontWeight: '800', color: colors.ink },
  newBtn:     { minHeight: 48, justifyContent: 'center' },
  newText:    { color: colors.primary, fontSize: 15, fontWeight: '800' },
  empty:      { textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 32, paddingHorizontal: 32 },
  snapBtn:    { flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', margin: 16,
                height: 60, borderRadius: 30, backgroundColor: colors.ink },
  snapText:   { color: '#fff', fontSize: 17, fontWeight: '800' },
});
