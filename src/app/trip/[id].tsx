import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, Expense, Trip, CATEGORIES, tripFileName } from '../../lib/supabase';
import { getUser, ownerKey } from '../../lib/user';

const CATEGORY_ICON: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  pranzo: 'restaurant-outline', cena: 'wine-outline', trasporto: 'train-outline',
  hotel: 'bed-outline', altro: 'receipt-outline',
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
    const signedUrls: Record<string, string> = {};
    await Promise.all(expenses.map(async (e) => {
      if (e.receipt_path) {
        const { data } = await supabase.storage
          .from('receipts').createSignedUrl(e.receipt_path, 7 * 24 * 3600);
        if (data?.signedUrl) signedUrls[e.id] = data.signedUrl;
      }
    }));

    const rows = [
      ...header,
      ...expenses.map(e => ({
        Data: e.date,
        Categoria: e.category,
        'Importo (€)': Number(e.amount).toFixed(2),
        Note: e.notes,
        Scontrino: signedUrls[e.id] ?? '',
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
        <View style={styles.totalRow}>
          <View>
            <Text style={styles.totalLabel}>{isClosed ? 'Chiusa' : 'In corso'}</Text>
            <Text style={styles.totalAmount}>€{total.toFixed(2)}</Text>
          </View>
          <View style={styles.totalCountBox}>
            <Text style={styles.totalCountNum}>{expenses.length}</Text>
            <Text style={styles.totalCountLabel}>{expenses.length === 1 ? 'spesa' : 'spese'}</Text>
          </View>
        </View>
      </View>
      {categoryTotals.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow} contentContainerStyle={styles.categoryRowContent}>
          {categoryTotals.map(({ cat, total: t }) => (
            <View key={cat} style={styles.categoryChip}>
              <Ionicons name={CATEGORY_ICON[cat] ?? 'receipt-outline'} size={18} color="#007AFF" />
              <Text style={styles.categoryAmount}>€{t.toFixed(2)}</Text>
              <Text style={styles.categoryName}>{cat}</Text>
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
            <View style={styles.cardIconWrap}>
              <Ionicons name={CATEGORY_ICON[item.category] ?? 'receipt-outline'} size={20} color="#007AFF" />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardCategory}>{item.category}</Text>
              <Text style={styles.cardDate}>{item.date}{item.notes ? ` · ${item.notes}` : ''}</Text>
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
                {exporting ? <ActivityIndicator color="#007AFF" size="small" /> : <Ionicons name="share-outline" size={22} color="#007AFF" />}
                <Text style={styles.bottomBarLabel}>Esporta</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.bottomBarBtn, styles.bottomBarBtnClose]} onPress={closeTrip} disabled={closing}>
                {closing ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="lock-closed-outline" size={22} color="#fff" />}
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
            <Ionicons name="share-outline" size={20} color="#fff" />
            <Text style={styles.exportBarText}>Invia Excel via mail</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.reopenBar} onPress={reopenTrip}>
            <Ionicons name="lock-open-outline" size={20} color="#007AFF" />
            <Text style={styles.reopenBarText}>Riapri trasferta</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#F2F2F7' },
  center:            { flex: 1, justifyContent: 'center' },
  totalBanner:       { backgroundColor: '#007AFF', paddingVertical: 18, paddingHorizontal: 20 },
  totalBannerClosed: { backgroundColor: '#636366' },
  totalRow:          { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  totalLabel:        { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '500', marginBottom: 2 },
  totalAmount:       { color: '#fff', fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  totalCountBox:     { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  totalCountNum:     { color: '#fff', fontSize: 22, fontWeight: '700' },
  totalCountLabel:   { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 1 },
  categoryRow:       { backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E5EA' },
  categoryRowContent:{ paddingHorizontal: 14, paddingVertical: 12, gap: 10, flexDirection: 'row' },
  categoryChip:      { alignItems: 'center', backgroundColor: '#F2F2F7', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minWidth: 72 },
  categoryEmoji:     { fontSize: 20 },
  categoryName:      { fontSize: 10, color: '#8E8E93', marginTop: 3, textTransform: 'capitalize', fontWeight: '500' },
  categoryAmount:    { fontSize: 13, fontWeight: '700', color: '#1C1C1E', marginTop: 2 },
  card:              { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 10, borderRadius: 14, padding: 14,
                       shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  cardIconWrap:      { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EAF2FF',
                       alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  cardBody:          { flex: 1 },
  cardCategory:      { fontSize: 15, fontWeight: '600', color: '#1C1C1E', textTransform: 'capitalize' },
  cardDate:          { fontSize: 12, color: '#8E8E93', marginTop: 2 },
  cardNotes:         { fontSize: 12, color: '#AEAEB2', marginTop: 2 },
  cardAmount:        { fontSize: 17, fontWeight: '700', color: '#007AFF' },
  empty:             { textAlign: 'center', color: '#C7C7CC', marginTop: 60, lineHeight: 24, fontSize: 15 },
  fab:               { position: 'absolute', bottom: 92, right: 20, width: 58, height: 58, borderRadius: 29, backgroundColor: '#007AFF', alignItems: 'center', justifyContent: 'center',
                       shadowColor: '#007AFF', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  fabText:           { color: '#fff', fontSize: 26, lineHeight: 30 },
  bottomBar:         { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E5E5EA', paddingBottom: 20, paddingTop: 10, paddingHorizontal: 16, gap: 12 },
  bottomBarBtn:      { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: '#F2F2F7' },
  bottomBarBtnClose: { backgroundColor: '#FF9500' },
  bottomBarIcon:     { fontSize: 20 },
  bottomBarLabel:    { fontSize: 12, color: '#3A3A3C', marginTop: 3, fontWeight: '600' },
  closedActions:     { gap: 10, margin: 16 },
  exportBar:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                       backgroundColor: '#007AFF', borderRadius: 14, padding: 16,
                       shadowColor: '#007AFF', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  exportBarText:     { color: '#fff', fontSize: 16, fontWeight: '700' },
  reopenBar:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                       backgroundColor: '#fff', borderRadius: 14, padding: 14,
                       borderWidth: 1.5, borderColor: '#007AFF' },
  reopenBarText:     { color: '#007AFF', fontSize: 15, fontWeight: '600' },
});
