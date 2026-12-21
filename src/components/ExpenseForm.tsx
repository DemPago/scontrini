import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Image } from 'react-native';
import { Text, TextInput } from './Text';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase, Category, CATEGORIES, CATEGORY_LABEL, Trip } from '../lib/supabase';
import { getSettings, limitFor, Settings } from '../lib/settings';
import { colors } from '../lib/theme';
import { getUser } from '../lib/user';
import { Attachment, analyzeReceipt, canAnalyze, isImage, pathsOf, signedReceiptUrl, uploadReceipt } from '../lib/receipts';
import { PickMode, pickAttachment } from '../lib/capture';
import { formatAmount, formatDate, fromISODate, parseAmount, parseKm, toISODate } from '../lib/format';
import { tripPeriod, tripTitle } from '../lib/trips';
import { KeyboardScreen } from './KeyboardScreen';

/** Un allegato già salvato (path) oppure appena scelto. */
type Item = Attachment & { path?: string };

interface Props {
  expenseId?: string;
  tripId?: string;
  photoUri?: string;
}

function PhotoButton({ icon, label, onPress }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.photoBtn} onPress={onPress}>
      <Ionicons name={icon} size={16} color="#fff" />
      <Text style={styles.photoBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Nuova spesa (con o senza trasferta già scelta) e modifica di una esistente. */
export default function ExpenseForm({ expenseId, tripId: initialTripId, photoUri }: Props) {
  const router = useRouter();

  const [loading, setLoading]   = useState(!!expenseId);
  const [trips, setTrips]       = useState<Trip[]>([]);
  const [tripsLoaded, setTripsLoaded] = useState(false);
  const [tripTouched, setTripTouched] = useState(false);
  const [receiptDate, setReceiptDate] = useState(() => toISODate(new Date()));
  const [pickedTripId, setTripId] = useState(initialTripId);
  const [date, setDate]         = useState(() => toISODate(new Date()));
  const [amount, setAmount]     = useState('');
  const [category, setCategory] = useState<Category>('altro');
  const [notes, setNotes]       = useState('');
  const [items, setItems]             = useState<Item[]>([]);
  const [originalPaths, setOriginalPaths] = useState<string[]>([]);
  const [km, setKm]             = useState('');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [savedRate, setSavedRate] = useState<number | null>(null);
  const [trip, setTrip]         = useState<Trip | null>(null);
  const [analyzing, setAnalyzing]     = useState(false);
  const [saving, setSaving]           = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const analyzedUri = useRef<string | null>(null);
  // Data e categoria cambiate a mano non vengono più sostituite dalla lettura automatica.
  const dateTouched = useRef(false);
  const categoryTouched = useRef(false);

  // Con più trasferte aperte si propone quella che comprende la data, altrimenti la più recente.
  const byDate = trips.find(t => t.start_date && t.end_date && receiptDate >= t.start_date && receiptDate <= t.end_date);
  const suggestedId = (byDate ?? trips[0])?.id;
  const tripId = !expenseId && !initialTripId && !tripTouched ? suggestedId : pickedTripId;
  const hasItems = useRef(!!expenseId);

  // La lettura automatica riempie i campi appena si sceglie una foto.
  const attach = useCallback(async (file: Attachment) => {
    const isFirst = !hasItems.current;
    hasItems.current = true;
    setItems(current => [...current, file]);
    if (!isFirst) return;
    analyzedUri.current = file.uri;
    if (!canAnalyze(file.name)) return;
    setAnalyzing(true);
    try {
      const found = await analyzeReceipt(file.uri);
      if (analyzedUri.current !== file.uri) return;
      const value = parseAmount(String(found.importo ?? ''));
      // Non si sovrascrive quello che l'utente ha già scritto.
      if (!isNaN(value)) setAmount(current => current || value.toFixed(2));
      if (found.data && /^\d{4}-\d{2}-\d{2}$/.test(found.data)) {
        if (!dateTouched.current) { setDate(found.data); setReceiptDate(found.data); }
      }
      const note = found.note ?? found.nota;
      if (note && note !== 'null') setNotes(current => current || note);
      if (!categoryTouched.current && (CATEGORIES as readonly string[]).includes(found.categoria ?? '')) setCategory(found.categoria as Category);
    } catch (err: any) {
      if (analyzedUri.current === file.uri) Alert.alert('Compila a mano', err.message);
    } finally {
      if (analyzedUri.current === file.uri) setAnalyzing(false);
    }
  }, []);

  useEffect(() => {
    if (photoUri) queueMicrotask(() => attach({ uri: photoUri, name: photoUri.split('/').pop() ?? 'scontrino.jpg' }));
  }, [photoUri, attach]);

  useEffect(() => {
    if (!expenseId) return;
    (async () => {
      const { data, error } = await supabase
        .from('expenses').select('*, expense_attachments(path, created_at)').eq('id', expenseId).single();
      if (error) {
        Alert.alert('Errore', 'Non riesco a caricare la spesa.');
        router.back();
        return;
      }
      setTripId(data.trip_id);
      setDate(data.date);
      setAmount(Number(data.amount).toFixed(2));
      setCategory(data.category);
      setNotes(data.notes ?? '');
      setKm(data.km ? String(data.km).replace('.', ',') : '');
      setSavedRate(data.km_rate);
      const paths = pathsOf(data);
      setOriginalPaths(paths);
      hasItems.current = paths.length > 0;
      setItems(await Promise.all(paths.map(async path => ({
        path,
        name: path.split('/').pop()!,
        uri: await signedReceiptUrl(path).catch(() => ''),
      }))));
      setLoading(false);
    })();
  }, [expenseId, router]);

  useEffect(() => { getSettings().then(setSettings); }, []);

  useEffect(() => {
    if (!tripId) return;
    supabase.from('trips').select('*').eq('id', tripId).single().then(({ data }) => setTrip(data));
  }, [tripId]);

  // Scelta della trasferta quando si parte dalla home.
  useFocusEffect(useCallback(() => {
    if (expenseId || initialTripId) return;
    supabase.from('trips').select('*').eq('status', 'open').order('created_at', { ascending: false })
      .then(({ data }) => {
        setTrips(data ?? []);
        setTripsLoaded(true);
      });
  }, [expenseId, initialTripId]));

  const add = async (mode: PickMode) => {
    const uri = await pickAttachment(mode);
    if (uri) attach({ uri, name: uri.split('/').pop() ?? 'scontrino.jpg' });
  };

  const removeItem = (index: number) => {
    if (items[index].uri === analyzedUri.current) {
      analyzedUri.current = null;
      setAnalyzing(false);
    }
    hasItems.current = items.length > 1;
    setItems(current => current.filter((_, i) => i !== index));
  };

  const isCar    = category === 'auto';
  const rate     = savedRate ?? settings?.km_rate ?? null;
  const distance = parseKm(km);
  const carAmount = isCar && rate && !isNaN(distance) ? Math.round(distance * rate * 100) / 100 : NaN;
  const value    = isCar ? carAmount : parseAmount(amount);
  const nights   = trip?.start_date && trip.end_date
    ? Math.round((fromISODate(trip.end_date).getTime() - fromISODate(trip.start_date).getTime()) / 86400000)
    : 1;
  const limit    = limitFor(settings, category, nights);

  const save = async () => {
    if (!tripId) { Alert.alert('Trasferta mancante', 'Scegli o crea una trasferta.'); return; }
    if (isCar && !rate) { Alert.alert('Manca il rimborso al km', 'Impostalo in Profilo → Massimali e auto.'); return; }
    if (isNaN(value)) {
      Alert.alert(isCar ? 'Chilometri' : 'Importo', isCar ? 'Inserisci i chilometri percorsi, con al massimo un decimale (per esempio 12,3).' : 'Inserisci un importo valido, per esempio 12,50.');
      return;
    }
    setSaving(true);
    try {
      const user = await getUser();
      if (!user) throw new Error('Sessione scaduta');
      const paths: string[] = [];
      for (const item of items) paths.push(item.path ?? await uploadReceipt(user.id, tripId, item));

      const row = {
        date, amount: value, category, notes: notes.trim(), receipt_path: paths[0] ?? null,
        km: isCar ? distance : null, km_rate: isCar ? rate : null,
      };
      const { data: saved, error } = expenseId
        ? await supabase.from('expenses').update(row).eq('id', expenseId).select('id').single()
        : await supabase.from('expenses').insert({ ...row, trip_id: tripId }).select('id').single();
      if (error) throw error;

      // Prima si aggiungono i nuovi allegati, poi si tolgono quelli rimossi: se qualcosa fallisce non se ne perde nessuno.
      const extras = paths.slice(1);
      const known = new Set(originalPaths.slice(1));
      const added = extras.filter(path => !known.has(path));
      if (added.length) {
        const { error: addError } = await supabase.from('expense_attachments')
          .insert(added.map(path => ({ expense_id: saved.id, path })));
        if (addError) {
          // Una spesa nuova a metà va tolta, altrimenti riprovando si duplica.
          if (!expenseId) await supabase.from('expenses').delete().eq('id', saved.id);
          throw addError;
        }
      }
      const dropped = originalPaths.slice(1).filter(path => !extras.includes(path));
      if (dropped.length) {
        const { error: dropError } = await supabase.from('expense_attachments')
          .delete().eq('expense_id', saved.id).in('path', dropped);
        if (dropError) throw dropError;
      }
      // I file tolti si eliminano solo dopo che la spesa è salvata.
      const removed = originalPaths.filter(p => !paths.includes(p));
      if (removed.length) await supabase.storage.from('receipts').remove(removed);
      router.back();
    } catch {
      setSaving(false);
      Alert.alert('Spesa non salvata', 'Controlla la connessione e riprova.');
    }
  };

  const remove = () => {
    Alert.alert('Elimina spesa', 'Eliminare la spesa e i suoi allegati?', [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('expenses').delete().eq('id', expenseId);
          if (error) { Alert.alert('Errore', 'Spesa non eliminata. Riprova.'); return; }
          if (originalPaths.length) await supabase.storage.from('receipts').remove(originalPaths);
          router.back();
      } },
    ]);
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#0F5C63" />;

  return (
    <KeyboardScreen
      style={styles.container}
      footer={
        <TouchableOpacity style={[styles.saveBtn, (saving || analyzing) && styles.disabled]} onPress={save} disabled={saving || analyzing}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Salva spesa</Text>}
        </TouchableOpacity>
      }
    >
      <Text style={styles.label}>Allegati: scontrino, ricevuta POS, PDF</Text>
      <View style={styles.thumbs}>
        {items.map((item, index) => (
          <View key={item.path ?? item.uri} style={styles.thumbRow}>
            {isImage(item.name)
              ? <Image source={{ uri: item.uri }} style={styles.preview} />
              : <View style={styles.file}>
                  <Ionicons name="document-text-outline" size={30} color={colors.muted} />
                </View>
            }
            <View style={styles.thumbInfo}>
              <Text style={styles.fileName} numberOfLines={2}>{item.name}</Text>
              <TouchableOpacity style={styles.removeItem} onPress={() => removeItem(index)}>
                <Text style={styles.removeText}>{isImage(item.name) ? 'Rimuovi foto' : 'Rimuovi file'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.photoButtons}>
        <PhotoButton icon="camera-outline" label="Fotocamera" onPress={() => add('camera')} />
        <PhotoButton icon="image-outline" label="Galleria" onPress={() => add('gallery')} />
        <PhotoButton icon="attach-outline" label="PDF o file" onPress={() => add('file')} />
      </View>

      {analyzing && (
        <View style={styles.analyzing}>
          <ActivityIndicator size="small" color="#0F5C63" />
          <Text style={styles.analyzingText}>Leggo lo scontrino…</Text>
        </View>
      )}

      {!expenseId && initialTripId && trip && (
        <>
          <Text style={styles.label}>Trasferta</Text>
          <View style={[styles.tripCard, styles.tripCardOn]}>
            <Ionicons name="location-outline" size={22} color={colors.primary} />
            <View style={styles.tripBody}>
              <Text style={styles.tripName}>{tripTitle(trip)}</Text>
              <Text style={styles.tripPeriod}>{tripPeriod(trip)} · la spesa va qui</Text>
            </View>
          </View>
        </>
      )}

      {!expenseId && !initialTripId && (
        <>
          <Text style={styles.label}>Trasferta</Text>
          {tripsLoaded && trips.length === 0 && (
            <View style={styles.noTrip}>
              <Text style={styles.noTripText}>Non hai trasferte in corso: la spesa va collegata a una trasferta.</Text>
              <TouchableOpacity style={styles.noTripBtn} onPress={() => router.push('/trip/add')}>
                <Text style={styles.saveText}>Crea trasferta</Text>
              </TouchableOpacity>
            </View>
          )}
          {trips.map(t => {
            const on = tripId === t.id;
            return (
              <TouchableOpacity
                key={t.id} style={[styles.tripCard, on && styles.tripCardOn]}
                accessibilityRole="radio" accessibilityState={{ selected: on }}
                onPress={() => { setTripTouched(true); setTripId(t.id); }}
              >
                <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>
                <View style={styles.tripBody}>
                  <Text style={styles.tripName}>{tripTitle(t)}</Text>
                  <Text style={styles.tripPeriod}>{tripPeriod(t)}</Text>
                  {on && trips.length > 1 && byDate?.id === t.id && !tripTouched && (
                    <Text style={styles.tripHint}>Consigliata: la data coincide</Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
          {trips.length > 0 && (
            <TouchableOpacity style={styles.newTrip} onPress={() => { setTripTouched(false); setTripId(undefined); router.push('/trip/add'); }}>
              <Text style={styles.newTripText}>+ Nuova trasferta</Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {trip?.start_date && trip.end_date && (date < trip.start_date || date > trip.end_date) && (
        <Text style={styles.warning}>La data è fuori dal periodo della trasferta ({tripPeriod(trip)}).</Text>
      )}

      {isCar ? (
        <>
          <Text style={styles.label}>Chilometri percorsi</Text>
          <TextInput style={styles.input} value={km} onChangeText={v => setKm(v.replace(/[^\d,.]/g, ""))} keyboardType="decimal-pad" placeholder="0" />
          <Text style={styles.hint}>
            {rate
              ? `${String(rate).replace('.', ',')} € al km${isNaN(carAmount) ? '' : ` = ${formatAmount(carAmount)}`}`
              : 'Imposta il rimborso al km in Profilo → Massimali e auto.'}
          </Text>
        </>
      ) : (
        <>
          <Text style={styles.label}>Importo (€)</Text>
          <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
          {limit != null && value > limit && (
            <Text style={styles.warning}>Supera il tuo massimale di {formatAmount(limit)}.</Text>
          )}
        </>
      )}

      <Text style={styles.label}>Data</Text>
      <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
        <Text style={styles.dateText}>{formatDate(date)}</Text>
      </TouchableOpacity>
      {showDatePicker && (
        <DateTimePicker
          value={fromISODate(date)}
          mode="date"
          onChange={(event, selected) => {
            setShowDatePicker(false);
            if (event.type !== 'dismissed' && selected) { dateTouched.current = true; setDate(toISODate(selected)); }
          }}
        />
      )}

      <Text style={styles.label}>Categoria</Text>
      <View style={styles.chips}>
        {[...CATEGORIES, ...(category === 'trasporto' ? ['trasporto' as const] : [])].map(c => (
          <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipActive]} onPress={() => { categoryTouched.current = true; setCategory(c); }}>
            <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{CATEGORY_LABEL[c]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Note (facoltative)</Text>
      <TextInput style={[styles.input, styles.notes]} value={notes} onChangeText={setNotes} placeholder="Es: cena con cliente" multiline />

      {expenseId && (
        <TouchableOpacity style={styles.deleteBtn} onPress={remove}>
          <Text style={styles.removeText}>Elimina spesa</Text>
        </TouchableOpacity>
      )}
      <View style={{ height: 40 }} />
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#F3F6F5', paddingHorizontal: 16 },
  center:          { flex: 1, justifyContent: 'center' },
  thumbs:          { gap: 10 },
  thumbRow:        { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  thumbInfo:       { flex: 1, alignItems: 'flex-start', gap: 6 },
  preview:         { width: 72, height: 92, borderRadius: 12, backgroundColor: '#E6ECEB', borderWidth: 1.5, borderColor: colors.primary },
  file:            { width: 72, height: 92, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center',
                     justifyContent: 'center', borderWidth: 1.5, borderColor: colors.primary },
  fileName:        { fontSize: 13, fontWeight: '700', color: colors.ink },
  removeItem:      { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: colors.danger, justifyContent: 'center' },
  photoButtons:    { flexDirection: 'row', gap: 8, marginTop: 10 },
  photoBtn:        { flex: 1, flexDirection: 'row', gap: 6, backgroundColor: '#0F5C63', borderRadius: 12,
                     minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  photoBtnText:    { color: '#fff', fontWeight: '700', fontSize: 13 },
  removeText:      { color: '#B3261E', textAlign: 'center', fontSize: 13, fontWeight: '800' },
  tripCard:        { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 16,
                     borderWidth: 1.5, borderColor: colors.cardBorder, padding: 12, minHeight: 56, marginBottom: 8 },
  tripCardOn:      { borderColor: colors.primary },
  radio:           { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.muted,
                     alignItems: 'center', justifyContent: 'center' },
  radioOn:         { borderColor: colors.primary },
  radioDot:        { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  tripBody:        { flex: 1 },
  tripName:        { fontSize: 16, fontWeight: '800', color: colors.ink },
  tripPeriod:      { fontSize: 13, color: colors.muted, fontWeight: '600' },
  tripHint:        { fontSize: 12, color: colors.primary, fontWeight: '700', marginTop: 2 },
  newTrip:         { minHeight: 48, justifyContent: 'center' },
  newTripText:     { color: colors.primary, fontSize: 15, fontWeight: '800' },
  noTrip:          { backgroundColor: colors.amberBg, borderWidth: 1, borderColor: colors.amberLine, borderRadius: 14, padding: 14, gap: 10 },
  noTripText:      { color: '#5E3900', fontSize: 15 },
  noTripBtn:       { backgroundColor: '#0F5C63', borderRadius: 14, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  hint:            { color: '#526368', marginTop: 6 },
  warning:         { backgroundColor: colors.amberBg, borderWidth: 1, borderColor: colors.amberLine, color: '#5E3900', borderRadius: 12, padding: 12, marginTop: 8,
                     fontWeight: '700', overflow: 'hidden' },
  analyzing:       { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  analyzingText:   { color: '#0F5C63' },
  label:           { fontSize: 11, fontWeight: '800', color: '#526368', marginTop: 18, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  input:           { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, fontSize: 16, color: '#14262A' },
  dateText:        { fontSize: 16, color: '#14262A' },
  notes:           { height: 80, textAlignVertical: 'top' },
  chips:           { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:            { backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive:      { backgroundColor: '#0F5C63', borderColor: '#0F5C63' },
  chipText:        { color: '#14262A' },
  chipTextActive:  { color: '#fff', fontWeight: '600' },
  saveBtn:         { backgroundColor: '#0F5C63', borderRadius: 26, height: 52, alignItems: 'center', justifyContent: 'center' },
  disabled:        { opacity: 0.5 },
  saveText:        { color: '#fff', fontSize: 17, fontWeight: '700' },
  deleteBtn:       { marginTop: 16 },
});
