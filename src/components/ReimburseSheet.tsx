import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { colors } from '../lib/theme';
import { supabase, Trip } from '../lib/supabase';
import { formatAmount, formatDate, fromISODate, toISODate } from '../lib/format';
import { tripTitle } from '../lib/trips';

/** Segna una trasferta inviata come rimborsata (con la data) o annulla il rimborso. */
export function ReimburseSheet({ trip, total, onClose, onDone }: {
  trip: Trip | null; total: number; onClose: () => void; onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!trip) return null;

  const done = !!trip.reimbursed_at;
  const save = async (value: string | null) => {
    setSaving(true);
    // Mezzogiorno locale: il giorno scelto non cambia con il fuso orario.
    const { error } = await supabase.from('trips').update({ reimbursed_at: value }).eq('id', trip.id);
    setSaving(false);
    if (error) { Alert.alert('Errore', 'Modifica non salvata. Riprova.'); return; }
    onDone();
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.grip} />
        <View style={styles.titleRow}>
          <Text style={styles.title}>{done ? 'Rimborso segnato' : 'Segna come rimborsata'}</Text>
          <TouchableOpacity style={styles.close} onPress={onClose}><Text style={styles.closeText}>Chiudi</Text></TouchableOpacity>
        </View>
        <Text style={styles.sub}>{tripTitle(trip)} · {formatAmount(total)}</Text>

        {done ? (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>RIMBORSATA IL</Text>
              <Text style={styles.value}>{formatDate(trip.reimbursed_at!.slice(0, 10))}</Text>
            </View>
            <TouchableOpacity style={styles.danger} disabled={saving} onPress={() => save(null)}>
              {saving ? <ActivityIndicator color={colors.danger} /> : <Text style={styles.dangerText}>Annulla il rimborso</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity style={styles.field} onPress={() => setPicking(true)}>
              <Text style={styles.label}>DATA DEL RIMBORSO</Text>
              <Text style={styles.value}>{formatDate(date)}</Text>
              <Text style={styles.hint}>Tocca per cambiare.</Text>
            </TouchableOpacity>
            {picking && (
              <DateTimePicker
                value={fromISODate(date)} mode="date" maximumDate={new Date()}
                onChange={(event, selected) => {
                  setPicking(false);
                  if (event.type !== 'dismissed' && selected) setDate(toISODate(selected));
                }}
              />
            )}
            <TouchableOpacity style={styles.primary} disabled={saving} onPress={() => save(`${date}T12:00:00`)}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Segna come rimborsata</Text>}
            </TouchableOpacity>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim:    { flex: 1, backgroundColor: 'rgba(20,38,42,0.55)' },
  sheet:    { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  grip:     { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, marginBottom: 10 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title:    { fontSize: 18, fontWeight: '800', color: colors.ink },
  close:    { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: colors.primary, justifyContent: 'center' },
  closeText:{ fontSize: 13, fontWeight: '800', color: colors.primary },
  sub:      { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: 14 },
  field:    { borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, padding: 14, gap: 2 },
  label:    { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 0.4 },
  value:    { fontSize: 18, fontWeight: '800', color: colors.ink },
  hint:     { fontSize: 12, color: colors.muted },
  primary:  { minHeight: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  danger:   { minHeight: 52, borderRadius: 26, borderWidth: 2, borderColor: colors.danger, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  dangerText: { color: colors.danger, fontSize: 16, fontWeight: '800' },
});
