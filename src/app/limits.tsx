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
    <KeyboardScreen style={styles.container} contentContainerStyle={styles.content}>
      {first && <Text style={styles.title}>I tuoi limiti</Text>}
      <Text style={styles.intro}>Ti avviso se li superi. Lascia vuoto ciò che non ti serve.</Text>
      {FIELDS.map(([key, label]) => (
        <View key={key} style={styles.row}>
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
      <TouchableOpacity style={styles.btn} onPress={() => save(false)} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Salva</Text>}
      </TouchableOpacity>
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
  intro:     { color: colors.muted, marginBottom: 16 },
  row:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card,
               borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 14, paddingVertical: 8 },
  label:     { fontSize: 15, fontWeight: '700' },
  input:     { width: 140, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
               paddingHorizontal: 10, textAlign: 'right', fontSize: 15 },
  btn:       { marginTop: 24, height: 56, borderRadius: 28, backgroundColor: colors.primary,
               alignItems: 'center', justifyContent: 'center' },
  btnText:   { color: '#fff', fontSize: 17, fontWeight: '800' },
  skip:      { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  skipText:  { color: colors.primary, fontWeight: '800' },
});
