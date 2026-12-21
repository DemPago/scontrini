import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, TextInput } from '../components/Text';
import { getSettings, saveSettings } from '../lib/settings';
import { colors } from '../lib/theme';
import { KeyboardScreen } from '../components/KeyboardScreen';

const FIELDS = [
  ['limit_colazione', 'Colazione (€)'],
  ['limit_pranzo', 'Pranzo (€)'],
  ['limit_cena', 'Cena (€)'],
  ['limit_hotel', 'Hotel, a notte (€)'],
  ['car_model', 'La tua auto'],
  ['km_rate', 'Rimborso al km (€)'],
] as const;

export default function LimitsScreen() {
  const router = useRouter();
  const { first } = useLocalSearchParams<{ first?: string }>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy]     = useState(false);

  useEffect(() => {
    getSettings().then(s => {
      if (!s) return;
      setValues(Object.fromEntries(FIELDS.map(([k]) => [k, s[k] == null ? '' : String(s[k]).replace('.', ',')])));
    });
  }, []);

  const close = () => (first ? router.replace('/') : router.back());

  const save = async (skip: boolean) => {
    const parsed: Record<string, string | number | null> = {};
    if (!skip) {
      for (const [key, label] of FIELDS) {
        const text = (values[key] ?? '').trim();
        if (key === 'car_model' || !text) { parsed[key] = text || null; continue; }
        const number = Number(text.replace(',', '.'));
        if (!(number >= 0)) { Alert.alert('Valore non valido', `Controlla il campo "${label}".`); return; }
        parsed[key] = number;
      }
    }
    setBusy(true);
    try {
      // Anche "Salta" salva una riga vuota, così non si richiede al prossimo accesso.
      await saveSettings(parsed);
      close();
    } catch {
      if (skip) close();
      else Alert.alert('Errore', 'Non salvato. Controlla la connessione e riprova.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardScreen style={styles.container} contentContainerStyle={styles.content} footer={
      <TouchableOpacity style={styles.btn} onPress={() => save(false)} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Salva</Text>}
      </TouchableOpacity>
    }>
      {first && <Text style={styles.title}>I tuoi limiti</Text>}
      <Text style={styles.intro}>Ti avviso se superi un massimale. Lascia vuoto ciò che non ti serve.</Text>
      {[['Massimali per spesa', FIELDS.slice(0, 4)], ['La tua auto', FIELDS.slice(4)]].map(([title, fields]) => (
        <View key={title as string}>
          <Text style={styles.section}>{title as string}</Text>
          <View style={[styles.card, { marginBottom: 16 }]}>
            {(fields as unknown as typeof FIELDS[number][]).map(([key, label], index) => (
              <View key={key} style={[styles.row, index > 0 && styles.rowLine]}>
                <Text style={styles.label}>{label}</Text>
                <TextInput
                  style={styles.input}
                  value={values[key] ?? ''}
                  onChangeText={v => setValues(current => ({ ...current, [key]: v }))}
                  keyboardType={key === 'car_model' ? 'default' : 'decimal-pad'}
                  placeholder="—"
                />
              </View>
            ))}
          </View>
        </View>
      ))}
      {first && (
        <TouchableOpacity style={styles.skip} onPress={() => save(true)} disabled={busy}>
          <Text style={styles.skipText}>Salta per ora</Text>
        </TouchableOpacity>
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content:   { padding: 16, paddingBottom: 40 },
  title:     { fontSize: 26, fontWeight: '800', marginTop: 32, marginBottom: 6 },
  intro:     { color: colors.primary, fontWeight: '600', backgroundColor: colors.primarySoft, borderRadius: 14, padding: 12, marginBottom: 16 },
  section:   { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 6, marginLeft: 4 },
  card:      { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, overflow: 'hidden' },
  rowLine:   { borderTopWidth: 1, borderTopColor: colors.line },
  row:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8 },
  label:     { fontSize: 15, fontWeight: '700' },
  input:     { width: 140, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
               paddingHorizontal: 10, textAlign: 'right', fontSize: 15 },
  btn:       { height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  btnText:   { color: '#fff', fontSize: 17, fontWeight: '800' },
  skip:      { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  skipText:  { color: colors.primary, fontWeight: '800' },
});
