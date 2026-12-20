import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator, Image } from 'react-native';
import { Text, TextInput } from './Text';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase, Category, CATEGORIES, Trip } from '../lib/supabase';
import { getUser } from '../lib/user';
import { Attachment, analyzeReceipt, isImage, signedReceiptUrl, uploadReceipt } from '../lib/receipts';
import { formatDate, fromISODate, parseAmount, toISODate } from '../lib/format';
import { tripTitle } from '../lib/trips';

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
  const [tripId, setTripId]     = useState(initialTripId);
  const [date, setDate]         = useState(() => toISODate(new Date()));
  const [amount, setAmount]     = useState('');
  const [category, setCategory] = useState<Category>('altro');
  const [notes, setNotes]       = useState('');
  const [attachment, setAttachment]   = useState<Attachment | null>(null);
  const [isNewFile, setIsNewFile]     = useState(false);
  const [originalPath, setOriginalPath] = useState<string | null>(null);
  const [analyzing, setAnalyzing]     = useState(false);
  const [saving, setSaving]           = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const analyzedUri = useRef<string | null>(null);

  // La lettura automatica riempie i campi appena si sceglie una foto.
  const attach = useCallback(async (file: Attachment) => {
    setAttachment(file);
    setIsNewFile(true);
    analyzedUri.current = file.uri;
    if (!isImage(file.name)) return;
    setAnalyzing(true);
    try {
      const found = await analyzeReceipt(file.uri);
      if (analyzedUri.current !== file.uri) return;
      const value = parseAmount(String(found.importo ?? ''));
      // Non si sovrascrive quello che l'utente ha già scritto.
      if (!isNaN(value)) setAmount(current => current || value.toFixed(2));
      if (found.data && /^\d{4}-\d{2}-\d{2}$/.test(found.data)) setDate(found.data);
      const note = found.note ?? found.nota;
      if (note && note !== 'null') setNotes(current => current || note);
      if (CATEGORIES.includes(found.categoria as Category)) setCategory(found.categoria as Category);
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
      const { data, error } = await supabase.from('expenses').select('*').eq('id', expenseId).single();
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
      setOriginalPath(data.receipt_path);
      if (data.receipt_path) {
        const uri = await signedReceiptUrl(data.receipt_path).catch(() => '');
        setAttachment({ uri, name: data.receipt_path.split('/').pop()! });
      }
      setLoading(false);
    })();
  }, [expenseId, router]);

  // Scelta della trasferta quando si parte dalla home.
  useFocusEffect(useCallback(() => {
    if (expenseId || initialTripId) return;
    supabase.from('trips').select('*').eq('status', 'open').order('created_at', { ascending: false })
      .then(({ data }) => {
        setTrips(data ?? []);
        setTripId(current => current ?? data?.[0]?.id);
      });
  }, [expenseId, initialTripId]));

  const pickImage = async (useCamera: boolean) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permesso negato', 'Abilita il permesso nelle impostazioni del telefono.'); return; }
    const options: ImagePicker.ImagePickerOptions = { quality: 0.7, mediaTypes: ['images'] };
    const result = useCamera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) {
      const uri = result.assets[0].uri;
      attach({ uri, name: uri.split('/').pop() ?? 'scontrino.jpg' });
    }
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (!result.canceled) attach({ uri: result.assets[0].uri, name: result.assets[0].name });
  };

  const removeAttachment = () => {
    analyzedUri.current = null;
    setAnalyzing(false);
    setAttachment(null);
    setIsNewFile(false);
  };

  const save = async () => {
    const value = parseAmount(amount);
    if (!tripId) { Alert.alert('Trasferta mancante', 'Scegli o crea una trasferta.'); return; }
    if (isNaN(value)) { Alert.alert('Importo', 'Inserisci un importo valido, per esempio 12,50.'); return; }
    setSaving(true);
    try {
      let receipt_path = attachment ? originalPath : null;
      if (attachment && isNewFile) {
        const user = await getUser();
        if (!user) throw new Error('Sessione scaduta');
        receipt_path = await uploadReceipt(user.id, tripId, attachment);
      }
      const row = { date, amount: value, category, notes: notes.trim(), receipt_path };
      const { error } = expenseId
        ? await supabase.from('expenses').update(row).eq('id', expenseId)
        : await supabase.from('expenses').insert({ ...row, trip_id: tripId });
      if (error) throw error;
      // Il vecchio file si elimina solo dopo che il nuovo è salvato.
      if (originalPath && originalPath !== receipt_path) {
        await supabase.storage.from('receipts').remove([originalPath]);
      }
      router.back();
    } catch {
      setSaving(false);
      Alert.alert('Spesa non salvata', 'Controlla la connessione e riprova.');
    }
  };

  const remove = () => {
    Alert.alert('Elimina spesa', 'Eliminare la spesa e il suo scontrino?', [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('expenses').delete().eq('id', expenseId);
          if (error) { Alert.alert('Errore', 'Spesa non eliminata. Riprova.'); return; }
          if (originalPath) await supabase.storage.from('receipts').remove([originalPath]);
          router.back();
      } },
    ]);
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#0F5C63" />;

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.photoRow}>
        {attachment && isImage(attachment.name)
          ? <Image source={{ uri: attachment.uri }} style={styles.preview} />
          : <View style={styles.placeholder}>
              <Ionicons name={attachment ? 'document-text-outline' : 'receipt-outline'} size={32} color="#526368" />
              <Text style={styles.placeholderText} numberOfLines={2}>{attachment?.name ?? 'Nessuno scontrino'}</Text>
            </View>
        }
        <View style={styles.photoButtons}>
          <PhotoButton icon="camera-outline" label="Fotocamera" onPress={() => pickImage(true)} />
          <PhotoButton icon="image-outline" label="Galleria" onPress={() => pickImage(false)} />
          <PhotoButton icon="attach-outline" label="PDF o file" onPress={pickDocument} />
          {attachment && (
            <TouchableOpacity onPress={removeAttachment}>
              <Text style={styles.removeText}>Togli allegato</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {analyzing && (
        <View style={styles.analyzing}>
          <ActivityIndicator size="small" color="#0F5C63" />
          <Text style={styles.analyzingText}>Leggo lo scontrino…</Text>
        </View>
      )}

      {!expenseId && !initialTripId && (
        <>
          <Text style={styles.label}>Trasferta</Text>
          <View style={styles.chips}>
            {trips.map(t => (
              <TouchableOpacity key={t.id} style={[styles.chip, tripId === t.id && styles.chipActive]} onPress={() => setTripId(t.id)}>
                <Text style={[styles.chipText, tripId === t.id && styles.chipTextActive]}>{tripTitle(t)}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.chip} onPress={() => { setTripId(undefined); router.push('/trip/add'); }}>
              <Text style={styles.chipText}>+ Nuova</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      <Text style={styles.label}>Importo (€)</Text>
      <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />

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
            if (event.type !== 'dismissed' && selected) setDate(toISODate(selected));
          }}
        />
      )}

      <Text style={styles.label}>Categoria</Text>
      <View style={styles.chips}>
        {CATEGORIES.map(c => (
          <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipActive]} onPress={() => setCategory(c)}>
            <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Note (facoltative)</Text>
      <TextInput style={[styles.input, styles.notes]} value={notes} onChangeText={setNotes} placeholder="Es: cena con cliente" multiline />

      <TouchableOpacity style={[styles.saveBtn, (saving || analyzing) && styles.disabled]} onPress={save} disabled={saving || analyzing}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Salva spesa</Text>}
      </TouchableOpacity>
      {expenseId && (
        <TouchableOpacity style={styles.deleteBtn} onPress={remove}>
          <Text style={styles.removeText}>Elimina spesa</Text>
        </TouchableOpacity>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#F3F6F5', paddingHorizontal: 16 },
  center:          { flex: 1, justifyContent: 'center' },
  photoRow:        { flexDirection: 'row', gap: 12, marginTop: 16 },
  preview:         { width: 140, height: 180, borderRadius: 12 },
  placeholder:     { width: 140, height: 180, borderRadius: 12, backgroundColor: '#E6ECEB',
                     alignItems: 'center', justifyContent: 'center', padding: 8, gap: 8 },
  placeholderText: { fontSize: 13, color: '#526368', textAlign: 'center' },
  photoButtons:    { flex: 1, justifyContent: 'center', gap: 8 },
  photoBtn:        { flexDirection: 'row', gap: 6, backgroundColor: '#0F5C63', borderRadius: 10,
                     padding: 12, alignItems: 'center', justifyContent: 'center' },
  photoBtnText:    { color: '#fff', fontWeight: '600' },
  removeText:      { color: '#B3261E', textAlign: 'center', fontSize: 14, paddingVertical: 4 },
  analyzing:       { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  analyzingText:   { color: '#0F5C63' },
  label:           { fontSize: 13, fontWeight: '600', color: '#526368', marginTop: 18, marginBottom: 6 },
  input:           { backgroundColor: '#fff', borderRadius: 10, padding: 14, fontSize: 16, color: '#14262A' },
  dateText:        { fontSize: 16, color: '#14262A' },
  notes:           { height: 80, textAlignVertical: 'top' },
  chips:           { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:            { backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive:      { backgroundColor: '#0F5C63' },
  chipText:        { color: '#14262A' },
  chipTextActive:  { color: '#fff', fontWeight: '600' },
  saveBtn:         { backgroundColor: '#0F5C63', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 24 },
  disabled:        { opacity: 0.5 },
  saveText:        { color: '#fff', fontSize: 17, fontWeight: '700' },
  deleteBtn:       { marginTop: 16 },
});
