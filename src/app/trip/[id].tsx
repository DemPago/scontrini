import React, { useCallback, useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase, Expense, Trip, CATEGORIES, CATEGORY_LABEL } from '../../lib/supabase';
import { deleteTrip, tripPeriod, tripTitle } from '../../lib/trips';
import { formatAmount, formatDate } from '../../lib/format';
import { categoryColors, colors } from '../../lib/theme';
import { Block, ReimbursedBadge, Separator } from '../../components/ui';
import { ReimburseSheet } from '../../components/ReimburseSheet';
import { AddSheet } from '../../components/AddSheet';

const CATEGORY_ICON: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  colazione: 'cafe-outline', pranzo: 'restaurant-outline', cena: 'wine-outline', treno_aereo: 'train-outline',
  taxi: 'car-outline', mezzi: 'bus-outline', parcheggio: 'location-outline', auto: 'speedometer-outline',
  trasporto: 'train-outline', hotel: 'bed-outline', altro: 'receipt-outline',
};

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router     = useRouter();
  const navigation = useNavigation();
  const insets     = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  const [reimbursing, setReimbursing] = useState(false);

  const [trip, setTrip]         = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading]   = useState(true);

  const load = useCallback(async () => {
    const [{ data: tripData, error: tripErr }, { data: expData, error: expErr }] = await Promise.all([
      supabase.from('trips').select('*').eq('id', id).single(),
      supabase.from('expenses').select('*').eq('trip_id', id).order('date', { ascending: false }),
    ]);
    if (tripErr || expErr) {
      Alert.alert('Errore', 'Non riesco a caricare la trasferta. Controlla la connessione e riprova.');
      setLoading(false);
      return;
    }
    setTrip(tripData);
    navigation.setOptions({ title: tripTitle(tripData) });
    setExpenses(expData);
    setLoading(false);
  }, [id, navigation]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const confirmDeleteTrip = () => {
    if (!trip) return;
    Alert.alert('Elimina trasferta', `Eliminare "${tripTitle(trip)}" e tutte le sue spese?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: async () => {
          try {
            await deleteTrip(trip);
            router.back();
          } catch {
            Alert.alert('Errore', 'Trasferta non eliminata. Riprova.');
          }
      } },
    ]);
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color={colors.primary} />;
  if (!trip) return null;

  const sent    = trip.status === 'closed';
  const total   = expenses.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100;
  const byCategory = [...CATEGORIES, 'trasporto' as const]
    .map(cat => ({ cat, total: expenses.filter(e => e.category === cat).reduce((s, e) => s + Number(e.amount), 0) }))
    .filter(c => c.total > 0);
  const missing = sent ? [] : expenses.filter(e => !e.receipt_path && e.category !== 'auto');
  const edit    = (e: Expense) => router.push({ pathname: '/expense/edit', params: { expenseId: e.id } });

  const header = (
    <>
      <Block>
        <View style={styles.summaryRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.period}>{tripPeriod(trip)}{sent ? ' · Inviata' : ' · In corso'}</Text>
            <Text style={styles.total}>{formatAmount(total)}</Text>
          </View>
          {!sent && (
            <TouchableOpacity style={styles.editBtn} onPress={() => router.push({ pathname: '/trip/add', params: { id } })}>
              <Text style={styles.editText}>Modifica</Text>
            </TouchableOpacity>
          )}
        </View>
        {trip.files_removed_at && <Text style={styles.period}>Allegati rimossi dopo 6 mesi dall’invio.</Text>}
        {sent && <ReimbursedBadge trip={trip} onPress={() => setReimbursing(true)} />}
        {byCategory.length > 0 && (
          <>
            <View style={styles.bar}>
              {byCategory.map(c => <View key={c.cat} style={{ flex: c.total, backgroundColor: categoryColors[c.cat] }} />)}
            </View>
            <View style={styles.legend}>
              {byCategory.map(c => (
                <View key={c.cat} style={styles.legendItem}>
                  <View style={[styles.dot, { backgroundColor: categoryColors[c.cat] }]} />
                  <Text style={styles.legendText}>{CATEGORY_LABEL[c.cat]} {formatAmount(c.total)}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Block>
      {missing.length > 0 && (
        <TouchableOpacity style={styles.warning} onPress={() => edit(missing[0])}>
          <Ionicons name="warning-outline" size={20} color={colors.warnInk} />
          <Text style={styles.warningText}>
            {missing.length === 1 ? '1 spesa senza allegato' : `${missing.length} spese senza allegato`} · Aggiungi
          </Text>
        </TouchableOpacity>
      )}
      {expenses.length > 0 && <Separator label="Spese" />}
    </>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={expenses}
        keyExtractor={e => e.id}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={styles.empty}>Nessuna spesa ancora.{'\n'}Aggiungi la prima con il pulsante qui sotto.</Text>}
        ListFooterComponent={
          <View>
            <TouchableOpacity style={styles.footer} onPress={() => router.push({ pathname: '/trip/add', params: { copyFrom: trip.id } })}>
              <Text style={styles.link}>Duplica trasferta</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footer} onPress={confirmDeleteTrip}>
              <Text style={styles.danger}>Elimina trasferta</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => {
              if (sent) { Alert.alert('Trasferta inviata', 'Una trasferta inviata non si modifica più.'); return; }
              edit(item);
            }}
          >
            <View style={styles.icon}>
              <Ionicons name={CATEGORY_ICON[item.category] ?? 'receipt-outline'} size={20} color={colors.primary} />
            </View>
            <View style={styles.body}>
              <Text style={styles.category}>{CATEGORY_LABEL[item.category]}</Text>
              <Text style={styles.detail} numberOfLines={1}>
                {formatDate(item.date)}{item.notes ? ` · ${item.notes}` : ''}
              </Text>
              {!sent && !item.receipt_path && item.category !== 'auto' && <Text style={styles.noFile}>manca l’allegato</Text>}
            </View>
            <Text style={styles.amount}>{formatAmount(Number(item.amount))}</Text>
          </TouchableOpacity>
        )}
      />

      <View style={[styles.actions, { paddingBottom: 12 + insets.bottom }]}>
        {sent ? (
          <TouchableOpacity style={styles.primary} onPress={() => router.push({ pathname: '/export/[id]', params: { id } })}>
            <Ionicons name="send-outline" size={20} color="#fff" />
            <Text style={styles.primaryText}>Invia di nuovo</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity style={expenses.length ? styles.add : styles.primary} onPress={() => setAdding(true)}>
              <Ionicons name="add" size={24} color={expenses.length ? colors.primary : '#fff'} />
              <Text style={expenses.length ? styles.addText : styles.primaryText}>Aggiungi spesa</Text>
            </TouchableOpacity>
            {expenses.length > 0 && (
              <TouchableOpacity style={styles.primary} onPress={() => router.push({ pathname: '/export/[id]', params: { id } })}>
                <Ionicons name="send-outline" size={20} color="#fff" />
                <Text style={styles.primaryText}>Invia nota spese</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
      <AddSheet visible={adding} onClose={() => setAdding(false)} tripId={id} />
      {reimbursing && <ReimburseSheet trip={trip} total={total} onClose={() => setReimbursing(false)} onDone={load} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: colors.bg },
  center:      { flex: 1, justifyContent: 'center' },
  summaryRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  total:       { fontSize: 38, fontWeight: '800', color: colors.ink },
  period:      { fontSize: 13, fontWeight: '700', color: colors.muted },
  editBtn:     { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, borderColor: colors.primary, justifyContent: 'center' },
  editText:    { color: colors.primary, fontSize: 14, fontWeight: '800' },
  bar:         { flexDirection: 'row', height: 14, borderRadius: 8, overflow: 'hidden', borderWidth: 1.5, borderColor: colors.primary, marginTop: 12 },
  legend:      { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  legendItem:  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot:         { width: 10, height: 10, borderRadius: 3 },
  legendText:  { fontSize: 13, color: colors.ink },
  warning:     { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 12,
                 minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.amberBg,
                 borderWidth: 1, borderColor: colors.amberLine },
  warningText: { color: colors.warnInk, fontWeight: '700' },
  card:        { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16,
                 borderWidth: 1, borderColor: colors.cardBorder, marginHorizontal: 16, marginBottom: 8, padding: 12 },
  icon:        { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  body:        { flex: 1 },
  category:    { fontSize: 15, fontWeight: '700', color: colors.ink },
  detail:      { fontSize: 12, color: colors.muted },
  noFile:      { fontSize: 12, color: colors.amber, fontWeight: '700' },
  amount:      { fontSize: 16, fontWeight: '800', color: colors.ink },
  empty:       { textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 40 },
  footer:      { padding: 20, alignItems: 'center' },
  link:        { color: colors.primary, textDecorationLine: 'underline', fontSize: 14, fontWeight: '700' },
  danger:      { color: colors.danger, textDecorationLine: 'underline', fontSize: 14 },
  actions:     { flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.card,
                 borderTopWidth: 1, borderTopColor: colors.headerLine,
                 elevation: 8, shadowColor: '#14262A', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.12, shadowRadius: 4 },
  add:         { flex: 1, height: 52, borderRadius: 26, borderWidth: 2, borderColor: colors.primary, flexDirection: 'row',
                 gap: 6, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  addText:     { color: colors.primary, fontSize: 15, fontWeight: '800' },
  primary:     { flex: 1, height: 52, borderRadius: 26, backgroundColor: colors.primary, flexDirection: 'row',
                 gap: 8, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
