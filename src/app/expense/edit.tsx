import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, Image,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase, Category, CATEGORIES } from '../../lib/supabase';
import { getUser, ownerKey } from '../../lib/user';

export default function EditExpenseScreen() {
  const router = useRouter();
  const { expenseId, tripName } = useLocalSearchParams<{ expenseId: string; tripId: string; tripName: string }>();

  const [loading, setLoading]           = useState(true);
  const [date, setDate]                 = useState('');
  const [amount, setAmount]             = useState('');
  const [category, setCategory]         = useState<Category>('altro');
  const [notes, setNotes]               = useState('');
  const [attachmentUri, setAttachmentUri]           = useState<string | null>(null);
  const [attachmentName, setAttachmentName]         = useState<string | null>(null);
  const [originalReceiptPath, setOriginalReceiptPath] = useState<string | null>(null);
  const [saving, setSaving]             = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    supabase.from('expenses').select('*').eq('id', expenseId).single().then(({ data }) => {
      if (!data) return;
      setDate(data.date);
      setAmount(String(data.amount));
      setCategory(data.category);
      setNotes(data.notes ?? '');
      setAttachmentUri(data.receipt_url ?? null);
      setOriginalReceiptPath(data.receipt_path ?? null);
      setLoading(false);
    });
  }, [expenseId]);

  const pickImage = async (useCamera: boolean) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permesso negato', 'Abilita il permesso nelle impostazioni.'); return; }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ImagePicker.MediaTypeOptions.Images });

    if (!result.canceled) {
      setAttachmentUri(result.assets[0].uri);
      setAttachmentName(null);
    }
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (!result.canceled && result.assets.length > 0) {
      setAttachmentUri(result.assets[0].uri);
      setAttachmentName(result.assets[0].name);
    }
  };

  const save = async () => {
    if (!amount || isNaN(parseFloat(amount))) { Alert.alert('Importo mancante', 'Inserisci un importo valido.'); return; }
    setSaving(true);

    let receipt_url: string | null = null;
    let receipt_path: string | null = null;

    const isNewAttachment = attachmentUri && !attachmentUri.startsWith('http');

    if (isNewAttachment) {
      const isDoc = !!attachmentName;
      const ext   = isDoc ? (attachmentName!.split('.').pop() ?? 'pdf') : (attachmentUri!.split('.').pop() ?? 'jpg');
      const slug  = (tripName ?? 'trasferta').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      const user  = await getUser();
      const owner = user ? ownerKey(user) : 'unknown';
      const path  = `${owner}/${slug}/${Date.now()}.${ext}`;

      const response = await fetch(attachmentUri!);
      const blob     = await response.blob();
      const mime     = isDoc ? (blob.type || `application/${ext}`) : `image/${ext}`;

      if (originalReceiptPath) await supabase.storage.from('receipts').remove([originalReceiptPath]);

      const { error: upErr } = await supabase.storage.from('receipts').upload(path, blob, { contentType: mime });
      if (upErr) { Alert.alert('Upload fallito', upErr.message); setSaving(false); return; }

      receipt_path = path;
      receipt_url  = supabase.storage.from('receipts').getPublicUrl(path).data.publicUrl;
    } else if (attachmentUri?.startsWith('http')) {
      receipt_url  = attachmentUri;
      receipt_path = originalReceiptPath;
    }

    const { error } = await supabase.from('expenses').update({
      date,
      amount: parseFloat(amount),
      category,
      notes,
      receipt_url,
      receipt_path,
    }).eq('id', expenseId);

    setSaving(false);
    if (error) { Alert.alert('Errore salvataggio', error.message); return; }
    router.back();
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#007AFF" />;

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.photoRow}>
        {attachmentUri && !attachmentName
          ? <Image source={{ uri: attachmentUri }} style={styles.preview} />
          : attachmentUri && attachmentName
          ? <View style={styles.photoPlaceholder}><Text style={styles.docIcon}>📄</Text><Text style={styles.photoPlaceholderText} numberOfLines={2}>{attachmentName}</Text></View>
          : <View style={styles.photoPlaceholder}><Text style={styles.photoPlaceholderText}>Nessun allegato</Text></View>
        }
        <View style={styles.photoButtons}>
          <TouchableOpacity style={styles.photoBtn} onPress={() => pickImage(true)}>
            <Text style={styles.photoBtnText}>📷 Fotocamera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.photoBtn, { marginTop: 8 }]} onPress={() => pickImage(false)}>
            <Text style={styles.photoBtnText}>🖼 Galleria</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.photoBtn, { marginTop: 8 }]} onPress={pickDocument}>
            <Text style={styles.photoBtnText}>📎 Documento</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.label}>Importo (€)</Text>
      <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />

      <Text style={styles.label}>Data</Text>
      <TouchableOpacity style={[styles.input, styles.dateBtn]} onPress={() => setShowDatePicker(true)}>
        <Text style={styles.dateBtnText}>{date}</Text>
      </TouchableOpacity>
      {showDatePicker && (
        <DateTimePicker
          value={new Date(date + 'T12:00:00')}
          mode="date"
          display="default"
          onChange={(_, selected) => {
            setShowDatePicker(false);
            if (selected) setDate(selected.toISOString().split('T')[0]);
          }}
        />
      )}

      <Text style={styles.label}>Categoria</Text>
      <View style={styles.categories}>
        {CATEGORIES.map(c => (
          <TouchableOpacity key={c} style={[styles.catChip, category === c && styles.catChipActive]} onPress={() => setCategory(c)}>
            <Text style={[styles.catText, category === c && styles.catTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Note (opzionale)</Text>
      <TextInput style={[styles.input, { height: 80 }]} value={notes} onChangeText={setNotes} placeholder="Es: cena con cliente" multiline />

      <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Salva modifiche</Text>}
      </TouchableOpacity>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:            { flex: 1, backgroundColor: '#f2f2f7', padding: 16 },
  center:               { flex: 1, justifyContent: 'center' },
  photoRow:             { flexDirection: 'row', gap: 12, marginBottom: 20 },
  preview:              { width: 120, height: 120, borderRadius: 10 },
  photoPlaceholder:     { width: 120, height: 120, borderRadius: 10, backgroundColor: '#ddd', alignItems: 'center', justifyContent: 'center' },
  photoPlaceholderText: { color: '#999', fontSize: 11, textAlign: 'center', paddingHorizontal: 4 },
  docIcon:              { fontSize: 28, marginBottom: 4 },
  photoButtons:         { flex: 1, justifyContent: 'center' },
  photoBtn:             { backgroundColor: '#007AFF', borderRadius: 8, padding: 10, alignItems: 'center' },
  photoBtnText:         { color: '#fff', fontWeight: '600' },
  label:                { fontSize: 13, color: '#666', marginBottom: 6, marginTop: 14 },
  input:                { backgroundColor: '#fff', borderRadius: 10, padding: 12, fontSize: 16 },
  dateBtn:              { justifyContent: 'center' },
  dateBtnText:          { fontSize: 16, color: '#1c1c1e' },
  categories:           { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip:              { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#e0e0e0' },
  catChipActive:        { backgroundColor: '#007AFF' },
  catText:              { fontSize: 14, color: '#444', textTransform: 'capitalize' },
  catTextActive:        { color: '#fff', fontWeight: '600' },
  saveBtn:              { marginTop: 28, backgroundColor: '#34C759', borderRadius: 12, padding: 16, alignItems: 'center' },
  saveBtnText:          { color: '#fff', fontSize: 17, fontWeight: '700' },
});
