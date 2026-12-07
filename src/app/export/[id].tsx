import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as MailComposer from 'expo-mail-composer';
import { useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';

export default function ExportScreen() {
  const { id, name, excelPath, surname } = useLocalSearchParams<{ id: string; name: string; excelPath: string; surname: string }>();

  const [toEmail, setToEmail]     = useState('');
  const [exporting, setExporting] = useState(false);

  const send = async () => {
    if (!toEmail.trim()) { Alert.alert('Email mancante', 'Inserisci un indirizzo email.'); return; }
    if (!(await MailComposer.isAvailableAsync())) { Alert.alert('Mail non disponibile', 'Configura un account email sul dispositivo.'); return; }

    setExporting(true);
    try {
      const { data: excelSigned, error: signErr } = await supabase.storage
        .from('exports').createSignedUrl(excelPath, 3600);
      if (signErr || !excelSigned?.signedUrl) throw new Error('Impossibile generare link Excel');

      const filename  = excelPath.split('/').pop() ?? `${name}.xlsx`;
      const localPath = `${FileSystem.cacheDirectory}${filename}`;
      if (!(await FileSystem.getInfoAsync(localPath)).exists) {
        await FileSystem.downloadAsync(excelSigned.signedUrl, localPath);
      }

      const { data: expenses } = await supabase
        .from('expenses')
        .select('id, receipt_path')
        .eq('trip_id', id);

      const attachments: string[] = [localPath];
      for (const e of (expenses ?? []) as { id: string; receipt_path: string | null }[]) {
        if (!e.receipt_path) continue;
        const { data: imgSigned } = await supabase.storage
          .from('receipts').createSignedUrl(e.receipt_path, 3600);
        if (!imgSigned?.signedUrl) continue;
        const ext       = e.receipt_path.split('.').pop() ?? 'jpg';
        const cachePath = `${FileSystem.cacheDirectory}receipt_${e.id}.${ext}`;
        if (!(await FileSystem.getInfoAsync(cachePath)).exists) {
          await FileSystem.downloadAsync(imgSigned.signedUrl, cachePath);
        }
        attachments.push(cachePath);
      }

      const result = await MailComposer.composeAsync({
        recipients: [toEmail.trim()],
        subject: `Note spese ${surname || 'Scontrini'} — ${name}`,
        body: `In allegato il riepilogo spese per "${name}".`,
        attachments,
      });
      if (result.status === MailComposer.MailComposerStatus.SENT) {
        Alert.alert('Inviata!', 'La mail è stata inviata con successo.');
      }
    } catch (err: any) {
      Alert.alert('Errore', err.message ?? String(err));
    } finally {
      setExporting(false);
    }
  };

  const filename = excelPath?.split('/').pop() ?? `${name}.xlsx`;

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.summary}>
        <View style={styles.summaryIcon}>
          <Ionicons name="document-text-outline" size={36} color="#007AFF" />
        </View>
        <Text style={styles.summaryName}>{name}</Text>
        <Text style={styles.summaryFile}>{filename}</Text>
      </View>

      <Text style={styles.label}>Destinatario</Text>
      <TextInput
        style={styles.input}
        value={toEmail}
        onChangeText={setToEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="amministrazione@azienda.it"
        autoFocus
      />

      <View style={styles.infoBox}>
        <Ionicons name="information-circle-outline" size={16} color="#007AFF" style={{ marginTop: 1 }} />
        <Text style={styles.infoText}>{"Verrà allegato l'Excel + tutte le foto degli scontrini."}</Text>
      </View>

      <TouchableOpacity style={styles.sendBtn} onPress={send} disabled={exporting}>
        {exporting
          ? <ActivityIndicator color="#fff" />
          : <><Ionicons name="send-outline" size={20} color="#fff" /><Text style={styles.sendBtnText}>Invia</Text></>
        }
      </TouchableOpacity>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#F2F2F7', padding: 16 },
  summary:      { backgroundColor: '#fff', borderRadius: 16, padding: 24, alignItems: 'center', marginBottom: 24,
                  shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  summaryIcon:  { width: 72, height: 72, borderRadius: 36, backgroundColor: '#EAF2FF',
                  alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  summaryName:  { fontSize: 18, fontWeight: '700', color: '#1C1C1E' },
  summaryFile:  { color: '#8E8E93', fontSize: 12, marginTop: 4 },
  label:        { fontSize: 13, fontWeight: '600', color: '#8E8E93', marginBottom: 6, marginTop: 16, textTransform: 'uppercase', letterSpacing: 0.5 },
  input:        { backgroundColor: '#fff', borderRadius: 12, padding: 14, fontSize: 16 },
  infoBox:      { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#EAF2FF', borderRadius: 12, padding: 14, marginTop: 20 },
  infoText:     { flex: 1, color: '#3A3A3C', fontSize: 13, lineHeight: 20 },
  sendBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                  marginTop: 28, backgroundColor: '#007AFF', borderRadius: 14, padding: 16 },
  sendBtnText:  { color: '#fff', fontSize: 17, fontWeight: '700' },
});
