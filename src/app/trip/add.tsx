import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase, tripLabel } from '../../lib/supabase';
import DateTimePicker from '@react-native-community/datetimepicker';
import { getUser, ownerKey } from '../../lib/user';
import { formatDate, fromISODate, toISODate } from '../../lib/format';

export default function NewTripScreen() {
  const router = useRouter();

  const [location, setLocation]   = useState('');
  const [start, setStart]         = useState(() => toISODate(new Date()));
  const [end, setEnd]             = useState(() => toISODate(new Date()));
  const [picking, setPicking]     = useState<'start' | 'end' | null>(null);
  const [eventName, setEventName] = useState('');
  const [saving, setSaving]       = useState(false);

  const pick = (value: string) => {
    if (picking === 'start') {
      setStart(value);
      if (end < value) setEnd(value);
    } else {
      setEnd(value < start ? start : value);
    }
  };

  const create = async () => {
    if (!location.trim()) { Alert.alert('Luogo mancante', 'Inserisci il luogo della trasferta.'); return; }

    setSaving(true);
    const year  = Number(start.slice(0, 4));
    const month = Number(start.slice(5, 7));
    const event_name = eventName.trim() || null;
    const name  = tripLabel({ location: location.trim(), year, month, event_name });
    const user  = await getUser();
    if (!user) { setSaving(false); Alert.alert('Errore', 'Sessione scaduta: accedi di nuovo.'); return; }

    const { error } = await supabase.from('trips').insert({
      name,
      // Lo slug è unico nel database tra tutti gli utenti: serve un suffisso.
      slug: `${name.toLowerCase().replace(/[^a-z0-9-_]/g, '-')}-${Date.now().toString(36)}`,
      location: location.trim(),
      year,
      month,
      event_name,
      start_date: start,
      end_date: end,
      status: 'open',
      owner: ownerKey(user),
    });

    setSaving(false);
    if (error) { Alert.alert('Errore', 'Trasferta non creata. Riprova.'); return; }
    router.back();
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Luogo *</Text>
      <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="Es: Torino" autoFocus />

      {(['start', 'end'] as const).map(which => (
        <React.Fragment key={which}>
          <Text style={styles.label}>{which === 'start' ? 'Dal' : 'Al'}</Text>
          <TouchableOpacity style={styles.input} onPress={() => setPicking(which)}>
            <Text>{formatDate(which === 'start' ? start : end)}</Text>
          </TouchableOpacity>
        </React.Fragment>
      ))}
      {picking && (
        <DateTimePicker
          value={fromISODate(picking === 'start' ? start : end)}
          mode="date"
          onChange={(event, selected) => {
            setPicking(null);
            if (event.type !== 'dismissed' && selected) pick(toISODate(selected));
          }}
        />
      )}

      <Text style={styles.label}>Nome evento (opzionale)</Text>
      <TextInput style={styles.input} value={eventName} onChangeText={setEventName} placeholder="Es: WaveByVento" />

      <TouchableOpacity style={styles.btn} onPress={create} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Crea trasferta</Text>}
      </TouchableOpacity>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#F2F2F7', padding: 20 },
  label:           { fontSize: 13, fontWeight: '600', color: '#8E8E93', marginBottom: 8, marginTop: 16, textTransform: 'uppercase', letterSpacing: 0.5 },
  input:           { backgroundColor: '#fff', borderRadius: 12, padding: 14, fontSize: 16 },
  btn:             { marginTop: 28, backgroundColor: '#007AFF', borderRadius: 14, padding: 16, alignItems: 'center' },
  btnText:         { color: '#fff', fontSize: 17, fontWeight: '700' },
});
