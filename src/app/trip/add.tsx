import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView } from 'react-native';
import { Text, TextInput } from '../../components/Text';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase, tripLabel } from '../../lib/supabase';
import { getUser, ownerKey } from '../../lib/user';
import { formatDate, fromISODate, toISODate } from '../../lib/format';
import { colors } from '../../lib/theme';
import { suggestPlaces } from '../../lib/cities';
import { CaptureMode, openExpense } from '../../lib/capture';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Nuova trasferta, oppure modifica se riceve un id. */
export default function TripFormScreen() {
  const router     = useRouter();
  const navigation = useNavigation();
  const { id, then, copyFrom } = useLocalSearchParams<{ id?: string; then?: CaptureMode; copyFrom?: string }>();
  const insets     = useSafeAreaInsets();

  const [location, setLocation]   = useState('');
  const [start, setStart]         = useState(() => toISODate(new Date()));
  const [end, setEnd]             = useState(() => toISODate(new Date()));
  const [picking, setPicking]     = useState<'start' | 'end' | null>(null);
  const [eventName, setEventName] = useState('');
  const [manager, setManager]     = useState('');
  const [origin, setOrigin]       = useState('');
  const [busy, setBusy]           = useState(!!id);
  const [used, setUsed]           = useState<string[]>([]);
  const [typing, setTyping]       = useState(false);

  useEffect(() => {
    getUser().then(async user => {
      if (!user) return;
      const { data } = await supabase.from('trips').select('location').eq('owner', ownerKey(user));
      setUsed([...new Set((data ?? []).map(t => t.location as string).filter(Boolean))]);
    });
  }, []);

  const places = typing ? suggestPlaces(location, used) : [];

  useEffect(() => {
    if (!id) return;
    navigation.setOptions({ title: 'Modifica trasferta' });
    supabase.from('trips').select('*').eq('id', id).single().then(({ data, error }) => {
      if (error) {
        Alert.alert('Errore', 'Non riesco a caricare la trasferta.');
        router.back();
        return;
      }
      setLocation(data.location);
      setEventName(data.event_name ?? '');
      setManager(data.manager ?? '');
      setOrigin(data.origin ?? '');
      // Le trasferte più vecchie hanno solo mese e anno.
      const fallback = `${data.year}-${String(data.month).padStart(2, '0')}-01`;
      setStart(data.start_date ?? fallback);
      setEnd(data.end_date ?? data.start_date ?? fallback);
      setBusy(false);
    });
  }, [id, navigation, router]);

  // "Duplica trasferta": luogo, evento e referenti si copiano, le date e le spese no.
  useEffect(() => {
    if (!copyFrom || id) return;
    supabase.from('trips').select('location, event_name, manager, origin').eq('id', copyFrom).single().then(({ data }) => {
      if (!data) return;
      setLocation(data.location ?? '');
      setEventName(data.event_name ?? '');
      setManager(data.manager ?? '');
      setOrigin(data.origin ?? '');
    });
  }, [copyFrom, id]);

  const pick = (value: string) => {
    if (picking === 'start') {
      setStart(value);
      if (end < value) setEnd(value);
    } else {
      setEnd(value < start ? start : value);
    }
  };

  const save = async () => {
    if (!location.trim()) { Alert.alert('Luogo mancante', 'Inserisci il luogo della trasferta.'); return; }

    setBusy(true);
    const year  = Number(start.slice(0, 4));
    const month = Number(start.slice(5, 7));
    const event_name = eventName.trim() || null;
    const name  = tripLabel({ location: location.trim(), year, month, event_name });
    const values = {
      name, location: location.trim(), year, month, event_name, start_date: start, end_date: end,
      manager: manager.trim() || null, origin: origin.trim() || null,
    };

    let error: unknown;
    let newId: string | undefined;
    if (id) {
      ({ error } = await supabase.from('trips').update(values).eq('id', id));
    } else {
      const user = await getUser();
      if (!user) { setBusy(false); Alert.alert('Errore', 'Sessione scaduta: accedi di nuovo.'); return; }
      const created = await supabase.from('trips').insert({
        ...values,
        // Lo slug è unico nel database tra tutti gli utenti: serve un suffisso.
        slug: `${name.toLowerCase().replace(/[^a-z0-9-_]/g, '-')}-${Date.now().toString(36)}`,
        status: 'open',
        owner: ownerKey(user),
      }).select('id').single();
      error = created.error;
      newId = created.data?.id;
    }

    if (error) { setBusy(false); Alert.alert('Errore', 'Trasferta non salvata. Riprova.'); return; }
    // Si arriva da "Scatta" senza trasferte aperte: ora si può aggiungere la spesa.
    if (then && newId) {
      if (!(await openExpense(router, then, newId, true).catch(() => false))) {
        router.replace({ pathname: '/trip/[id]', params: { id: newId } });
      }
      return;
    }
    router.back();
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding" keyboardVerticalOffset={90}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {then && <Text style={styles.intro}>Ogni spesa sta in una trasferta. Dimmi dove sei, poi la aggiungiamo.</Text>}
        <Text style={styles.label}>Luogo</Text>
        <TextInput
          style={styles.input}
          value={location}
          onChangeText={v => { setLocation(v); setTyping(true); }}
          placeholder="Es: Torino"
          autoFocus={!id}
        />
        {places.length > 0 && (
          <View style={styles.places}>
            {places.map(p => (
              <TouchableOpacity
                key={`${p.name}-${p.country}`}
                style={styles.place}
                onPress={() => { setLocation(p.name); setTyping(false); }}
              >
                <Text style={styles.placeName}>{p.name}</Text>
                <Text style={styles.placeCountry}>{p.country ?? 'già usato'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.dates}>
          {(['start', 'end'] as const).map(which => (
            <View key={which} style={styles.date}>
              <Text style={styles.label}>{which === 'start' ? 'Dal' : 'Al'}</Text>
              <TouchableOpacity style={styles.input} onPress={() => setPicking(which)}>
                <Text style={styles.value}>{formatDate(which === 'start' ? start : end)}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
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

        <Text style={styles.label}>Nome evento (facoltativo)</Text>
        <TextInput style={styles.input} value={eventName} onChangeText={setEventName} placeholder="Es: conferenza annuale" />

        <Text style={styles.label}>Partenza da (facoltativo)</Text>
        <TextInput style={styles.input} value={origin} onChangeText={setOrigin} placeholder="Es: Roma" />

        <Text style={styles.label}>Responsabile (facoltativo)</Text>
        <TextInput style={styles.input} value={manager} onChangeText={setManager} placeholder="Nome e cognome" />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <TouchableOpacity style={styles.btn} onPress={save} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{id ? 'Salva' : then === 'camera' ? 'Continua e scatta' : then ? 'Continua' : 'Crea trasferta'}</Text>}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content:   { padding: 16 },
  intro:     { fontSize: 15, lineHeight: 21, color: colors.muted, fontWeight: '600' },
  label:     { fontSize: 11, fontWeight: '800', color: colors.muted, marginTop: 14, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  input:     { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, fontSize: 16, color: colors.ink },
  value:     { fontSize: 16, color: colors.ink },
  places:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  place:     { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14,
               borderRadius: 22, backgroundColor: colors.primarySoft },
  placeName: { fontWeight: '700', color: colors.primaryInk },
  placeCountry: { fontSize: 11, color: colors.muted },
  dates:     { flexDirection: 'row', gap: 10 },
  date:      { flex: 1 },
  footer:    { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.headerLine, paddingHorizontal: 16, paddingTop: 10,
               elevation: 8, shadowColor: '#14262A', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.12, shadowRadius: 4 },
  btn:       { height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  btnText:   { color: '#fff', fontSize: 17, fontWeight: '800' },
});
