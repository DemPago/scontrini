import React, { useCallback, useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { supabase, Expense, Trip, CATEGORIES, CATEGORY_LABEL } from '../../lib/supabase';
import { pathsOf } from '../../lib/receipts';
import { deleteTrip, tripPeriod, tripStatus, tripTitle } from '../../lib/trips';
import { formatAmount, formatDate } from '../../lib/format';
import { categoryColors, colors } from '../../lib/theme';
import { StatusPill } from '../../components/ui';

const CATEGORY_ICON: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  colazione: 'cafe-outline', pranzo: 'restaurant-outline', cena: 'wine-outline', treno_aereo: 'train-outline',
  taxi: 'car-outline', mezzi: 'bus-outline', parcheggio: 'location-outline', auto: 'speedometer-outline',
  trasporto: 'train-outline', hotel: 'bed-outline', altro: 'receipt-outline',
};

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router     = useRouter();
  const navigation = useNavigation();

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

  const deleteExpense = (expense: Expense) => {
    Alert.alert('Elimina', `Eliminare la spesa di ${formatAmount(Number(expense.amount))}?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: async () => {
          const { data: extra } = await supabase
            .from('expense_attachments').select('path').eq('expense_id', expense.id);
          const paths = pathsOf({ ...expense, expense_attachments: extra });
          const { error } = await supabase.from('expenses').delete().eq('id', expense.id);
          if (error) Alert.alert('Errore', 'Spesa non eliminata. Riprova.');
          else if (paths.length) await supabase.storage.from('receipts').remove(paths);
          load();
      } },
    ]);
  };

  const reopenTrip = () => {
    Alert.alert('Riapri trasferta', 'Serve solo per correggere un errore: poi andrà inviata di nuovo.', [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Riapri', onPress: async () => {
          const { error } = await supabase.from('trips').update({ status: 'open', sent_at: null }).eq('id', id);
          if (error) Alert.alert('Errore', 'Modifica non salvata. Riprova.');
          load();
      } },
    ]);
  };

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
  const total   = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const byCategory = [...CATEGORIES, 'trasporto' as const]
    .map(cat => ({ cat, total: expenses.filter(e => e.category === cat).reduce((s, e) => s + Number(e.amount), 0) }))
    .filter(c => c.total > 0);
  const missing = sent ? [] : expenses.filter(e => !e.receipt_path && e.category !== 'auto');
  const edit    = (e: Expense) => router.push({ pathname: '/expense/edit', params: { expenseId: e.id } });

  const header = (
    <>
      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <Text style={styles.total}>{formatAmount(total)}</Text>
          <StatusPill status={tripStatus(trip)} />
        </View>
        {trip.files_removed_at && <Text style={styles.period}>Allegati rimossi dopo 6 mesi dall’invio.</Text>}
        <View style={styles.summaryRow}>
          <Text style={styles.period}>{tripPeriod(trip)}</Text>
          {!sent && (
            <TouchableOpacity style={styles.link} onPress={() => router.push({ pathname: '/trip/add', params: { id } })}>
              <Text style={styles.linkText}>Modifica</Text>
            </TouchableOpacity>
          )}
        </View>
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
      </View>
      {missing.length > 0 && (
        <TouchableOpacity style={styles.warning} onPress={() => edit(missing[0])}>
          <Ionicons name="warning-outline" size={20} color={colors.warnInk} />
          <Text style={styles.warningText}>
            {missing.length === 1 ? '1 spesa senza allegato' : `${missing.length} spese senza allegato`} · Aggiungi
          </Text>
        </TouchableOpacity>
      )}
    </>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={expenses}
        keyExtractor={e => e.id}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={styles.empty}>Nessuna spesa ancora.{'\n'}Premi + per aggiungerne una.</Text>}
        ListFooterComponent={
          <TouchableOpacity style={styles.footer} onPress={confirmDeleteTrip}>
            <Text style={styles.danger}>Elimina trasferta</Text>
          </TouchableOpacity>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => {
              if (sent) { Alert.alert('Trasferta inviata', 'Per correggere una spesa riapri la trasferta.'); return; }
              edit(item);
            }}
            onLongPress={() => !sent && deleteExpense(item)}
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

      <View style={styles.actions}>
        {sent ? (
          <>
            <TouchableOpacity style={styles.secondary} onPress={reopenTrip}>
              <Text style={styles.linkText}>Riapri</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primary} onPress={() => router.push({ pathname: '/export/[id]', params: { id } })}>
              <Ionicons name="send-outline" size={20} color="#fff" />
              <Text style={styles.primaryText}>Invia di nuovo</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity
              style={expenses.length ? styles.add : styles.primary}
              accessibilityLabel="Aggiungi spesa"
              onPress={() => router.push({ pathname: '/expense/add', params: { tripId: id } })}
            >
              <Ionicons name="add" size={26} color={expenses.length ? colors.primary : '#fff'} />
              {!expenses.length && <Text style={styles.primaryText}>Aggiungi spesa</Text>}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: colors.bg },
  center:      { flex: 1, justifyContent: 'center' },
  summary:     { margin: 16, backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 10 },
  summaryRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  total:       { fontSize: 40, fontWeight: '800', color: colors.ink },
  period:      { fontSize: 14, color: colors.muted },
  link:        { minHeight: 44, justifyContent: 'center', paddingLeft: 16 },
  linkText:    { color: colors.primary, fontSize: 15, fontWeight: '800' },
  bar:         { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 },
  legend:      { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem:  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot:         { width: 10, height: 10, borderRadius: 3 },
  legendText:  { fontSize: 13, color: colors.ink },
  warning:     { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 12,
                 minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.warnBg },
  warningText: { color: colors.warnInk, fontWeight: '700' },
  card:        { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card,
                 marginHorizontal: 16, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  icon:        { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  body:        { flex: 1 },
  category:    { fontSize: 15, fontWeight: '700', color: colors.ink },
  detail:      { fontSize: 12, color: colors.muted },
  noFile:      { fontSize: 12, color: '#8A4B00', fontWeight: '700' },
  amount:      { fontSize: 16, fontWeight: '800', color: colors.ink },
  empty:       { textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 40 },
  footer:      { padding: 20, alignItems: 'center' },
  danger:      { color: colors.danger },
  actions:     { flexDirection: 'row', gap: 10, padding: 16 },
  add:         { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: colors.primary,
                 backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  secondary:   { height: 56, paddingHorizontal: 22, borderRadius: 28, borderWidth: 2, borderColor: colors.primary,
                 backgroundColor: colors.card, justifyContent: 'center' },
  primary:     { flex: 1, height: 56, borderRadius: 28, backgroundColor: colors.primary, flexDirection: 'row',
                 gap: 10, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
