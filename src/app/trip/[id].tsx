import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, Expense, Trip, CATEGORIES, tripFileName } from '../../lib/supabase';
import { getUser, ownerKey } from '../../lib/user';

const CATEGORY_EMOJI: Record<string, string> = {
  pranzo: '🍝', cena: '🍷', trasporto: '🚆', hotel: '🏨', altro: '📎',
};

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router     = useRouter();
  const navigation = useNavigation();

  const [trip, setTrip]         = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading]   = useState(true);
  const [closing, setClosing]   = useState(false);
  const [exporting, setExporting] = useState(false);
  const [total, setTotal]       = useState(0);
  const [cognome, setCognome]   = useState('');
  const [azienda, setAzienda]   = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const user = await getUser();
    if (user) { setCognome(user.cognome); setAzienda(user.azienda); }
    const [{ data: tripData }, { data: expData }] = await Promise.all([
      supabase.from('trips').select('*').eq('id', id).single(),
      supabase.from('expenses').select('*').eq('trip_id', id).order('date', { ascending: false }),
    ]);
    if (tripData) {
      setTrip(tripData);
      navigation.setOptions({ title: tripData.name });
    }
    setExpenses(expData ?? []);
    setTotal((expData ?? []).reduce((s, e) => s + Number(e.amount), 0));
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const deleteExpense = (expense: Expense) => {
    Alert.alert('Elimina', `Eliminare la spesa di €${expense.amount}?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina', style: 'destructive', onPress: async () => {
          if (expense.receipt_path) await supabase.storage.from('receipts').remove([expense.receipt_path]);
          await supabase.from('expenses').delete().eq('id', expense.id);
          load();
        },
      },
    ]);
  };

  const generateExcel = async (): Promise<{ localPath: string; path: string; excel_url: string } | null> => {
    if (!trip) return null;
    const header = [
      { Data: `Dipendente: ${cognome}`, Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
      { Data: `Azienda: ${azienda}`, Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
      { Data: `Trasferta: ${trip.name}`, Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
      { Data: '', Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
    ];
    const rows = [
      ...header,
      ...expenses.map(e => ({
        Data: e.date,
        Categoria: e.category,
        'Importo (€)': Number(e.amount).toFixed(2),
        Note: e.notes,
        Scontrino: e.receipt_url ?? '',
      })),
      { Data: '', Categoria: 'TOTALE', 'Importo (€)': total.toFixed(2), Note: '', Scontrino: '' },
    ];

    const ws       = XLSX.utils.json_to_sheet(rows, { skipHeader: false });
    const wb       = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Spese');
    const base64   = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
    const filename = tripFileName(trip, cognome || 'Scontrini');
    const user     = await getUser();
    const owner    = user ? ownerKey(user) : 'unknown';
    const path     = `${owner}/${filename}`;
    const localPath = `${FileSystem.cacheDirectory}${filename}`;

    await FileSystem.writeAsStringAsync(localPath, base64, { encoding: FileSystem.EncodingType.Base64 });

    const { data: { session } } = await supabase.auth.getSession();
    const uploadRes = await FileSystem.uploadAsync(
      `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/exports/${path}`,
      localPath,
      {
        httpMethod: 'POST',
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'x-upsert': 'true',
        },
      }
    );

    if (uploadRes.status >= 300) {
      Alert.alert('Upload fallito', uploadRes.body);
      return null;
    }

    const excel_url = supabase.storage.from('exports').getPublicUrl(path).data.publicUrl;
    return { localPath, path, excel_url };
  };

  const closeTrip = async () => {
    if (!trip || expenses.length === 0) { Alert.alert('Nessuna spesa', 'Aggiungi almeno una spesa prima di chiudere.'); return; }
    Alert.alert('Chiudi trasferta', "Genera l'Excel su Supabase e chiudi la trasferta?", [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Chiudi', onPress: async () => {
          setClosing(true);
          try {
            const result = await generateExcel();
            if (!result) return;
            await supabase.from('trips').update({ status: 'closed', excel_url: result.excel_url }).eq('id', id);
            load();
          } catch (err: any) {
            Alert.alert('Errore', err.message ?? String(err));
          } finally {
            setClosing(false);
          }
        },
      },
    ]);
  };

  const exportOnly = async () => {
    if (!trip || expenses.length === 0) return;
    setExporting(true);
    try {
      const result = await generateExcel();
      if (!result) return;
      router.push({ pathname: '/export/[id]', params: { id, name: trip.name, excelUrl: result.excel_url, surname: cognome } });
    } catch (err: any) {
      Alert.alert('Errore', err.message ?? String(err));
    } finally {
      setExporting(false);
    }
  };

  const reopenTrip = () => {
    Alert.alert('Riapri trasferta', 'Vuoi riaprire la trasferta per aggiungere altre spese?', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Riapri', onPress: async () => {
          await supabase.from('trips').update({ status: 'open', excel_url: null }).eq('id', id);
          load();
        },
      },
    ]);
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#007AFF" />;

  const isClosed = trip?.status === 'closed';

  const categoryTotals = CATEGORIES.map(cat => ({
    cat,
    total: expenses.filter(e => e.category === cat).reduce((s, e) => s + Number(e.amount), 0),
  })).filter(c => c.total > 0);

  const header = (
    <>
      <View style={[styles.totalBanner, isClosed && styles.totalBannerClosed]}>
        <Text style={styles.totalLabel}>{isClosed ? '🔒 Trasferta chiusa' : 'Totale trasferta'}</Text>
        <Text style={styles.totalAmount}>€{total.toFixed(2)}</Text>
      </View>
      {categoryTotals.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow} contentContainerStyle={styles.categoryRowContent}>
          {categoryTotals.map(({ cat, total: t }) => (
            <View key={cat} style={styles.categoryChip}>
              <Text style={styles.categoryEmoji}>{CATEGORY_EMOJI[cat] ?? '📎'}</Text>
              <Text style={styles.categoryName}>{cat}</Text>
              <Text style={styles.categoryAmount}>€{t.toFixed(2)}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={expenses}
        keyExtractor={e => e.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={styles.empty}>Nessuna spesa ancora.{'\n'}Premi + per aggiungerne una.</Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => {
              if (isClosed) { Alert.alert('Trasferta chiusa', 'Riapri la trasferta per modificare le spese.'); return; }
              router.push({ pathname: '/expense/edit', params: { expenseId: item.id, tripId: id, tripName: trip?.name } });
            }}
            onLongPress={() => !isClosed && deleteExpense(item)}
          >
            <Text style={styles.cardEmoji}>{CATEGORY_EMOJI[item.category] ?? '📎'}</Text>
            <View style={styles.cardBody}>
              <Text style={styles.cardCategory}>{item.category}</Text>
              <Text style={styles.cardDate}>{item.date}</Text>
              {item.notes ? <Text style={styles.cardNotes} numberOfLines={1}>{item.notes}</Text> : null}
            </View>
            <Text style={styles.cardAmount}>€{Number(item.amount).toFixed(2)}</Text>
          </TouchableOpacity>
        )}
      />

      {!isClosed && (
        <>
          {expenses.length > 0 && (
            <View style={styles.bottomBar}>
              <TouchableOpacity style={styles.bottomBarBtn} onPress={exportOnly} disabled={exporting}>
                {exporting ? <ActivityIndicator color="#007AFF" size="small" /> : <Text style={styles.bottomBarIcon}>📤</Text>}
                <Text style={styles.bottomBarLabel}>Esporta</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.bottomBarBtn, styles.bottomBarBtnClose]} onPress={closeTrip} disabled={closing}>
                {closing ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.bottomBarIcon}>🔒</Text>}
                <Text style={[styles.bottomBarLabel, { color: '#fff' }]}>Chiudi</Text>
              </TouchableOpacity>
            </View>
          )}
          <TouchableOpacity
            style={styles.fab}
            onPress={() => router.push({ pathname: '/expense/add', params: { tripId: id, tripName: trip?.name } })}
          >
            <Text style={styles.fabText}>+</Text>
          </TouchableOpacity>
        </>
      )}

      {isClosed && (
        <View style={styles.closedActions}>
          <TouchableOpacity
            style={styles.exportBar}
            onPress={() => router.push({ pathname: '/export/[id]', params: { id, name: trip!.name, excelUrl: trip!.excel_url!, surname: cognome } })}
          >
            <Text style={styles.exportBarText}>📤 Invia Excel via mail</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.reopenBar} onPress={reopenTrip}>
            <Text style={styles.reopenBarText}>🔓 Riapri trasferta</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#f2f2f7' },
  center:            { flex: 1, justifyContent: 'center' },
  totalBanner:       { backgroundColor: '#007AFF', paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center' },
  totalBannerClosed: { backgroundColor: '#8e8e93' },
  totalLabel:        { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  totalAmount:       { color: '#fff', fontSize: 28, fontWeight: '700', marginTop: 2 },
  categoryRow:       { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  categoryRowContent:{ paddingHorizontal: 12, paddingVertical: 10, gap: 8, flexDirection: 'row' },
  categoryChip:      { alignItems: 'center', backgroundColor: '#f2f2f7', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  categoryEmoji:     { fontSize: 18 },
  categoryName:      { fontSize: 11, color: '#8e8e93', marginTop: 2, textTransform: 'capitalize' },
  categoryAmount:    { fontSize: 13, fontWeight: '700', color: '#1c1c1e', marginTop: 1 },
  card:              { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 10, borderRadius: 12, padding: 14 },
  cardEmoji:         { fontSize: 28, marginRight: 12 },
  cardBody:          { flex: 1 },
  cardCategory:      { fontSize: 15, fontWeight: '600', textTransform: 'capitalize' },
  cardDate:          { fontSize: 12, color: '#888', marginTop: 2 },
  cardNotes:         { fontSize: 12, color: '#aaa', marginTop: 2 },
  cardAmount:        { fontSize: 18, fontWeight: '700', color: '#007AFF' },
  empty:             { textAlign: 'center', color: '#aaa', marginTop: 60, lineHeight: 24 },
  fab:               { position: 'absolute', bottom: 92, right: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: '#007AFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, elevation: 6 },
  fabText:           { color: '#fff', fontSize: 24, lineHeight: 28 },
  bottomBar:         { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e5e5ea', paddingBottom: 16, paddingTop: 10 },
  bottomBarBtn:      { flex: 1, alignItems: 'center', paddingVertical: 6 },
  bottomBarBtnClose: { backgroundColor: '#FF9500', borderRadius: 10, marginRight: 16, marginBottom: 0 },
  bottomBarIcon:     { fontSize: 22 },
  bottomBarLabel:    { fontSize: 11, color: '#8e8e93', marginTop: 2, fontWeight: '500' },
  closedActions:     { gap: 10, margin: 16 },
  exportBar:         { backgroundColor: '#34C759', borderRadius: 12, padding: 16, alignItems: 'center' },
  exportBarText:     { color: '#fff', fontSize: 16, fontWeight: '700' },
  reopenBar:         { backgroundColor: '#FF9500', borderRadius: 12, padding: 14, alignItems: 'center' },
  reopenBarText:     { color: '#fff', fontSize: 15, fontWeight: '600' },
});
