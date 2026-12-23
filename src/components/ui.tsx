import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { colors } from '../lib/theme';
import { Trip } from '../lib/supabase';
import { daysSinceSent, LATE_AFTER_DAYS, sentLabel, tripPeriod, tripTitle } from '../lib/trips';
import { formatAmount } from '../lib/format';

/** Blocco chiaro sotto la barra del titolo: totali e riepilogo della schermata. */
export function Block({ children }: { children: React.ReactNode }) {
  return <View style={styles.block}>{children}</View>;
}

/** Riga di separazione con un titolo al centro. */
export function Separator({ label }: { label: string }) {
  return (
    <View style={styles.separator}>
      <View style={styles.sepLine} />
      <Text style={styles.sepText}>{label}</Text>
      <View style={styles.sepLine} />
    </View>
  );
}

/** Icona € per il rimborso: ambra se si attende, verde se incassato. Si tocca per cambiare. */
export function ReimbursedBadge({ trip, onPress }: { trip: Trip; onPress?: () => void }) {
  const done = !!trip.reimbursed_at;
  return (
    <TouchableOpacity style={styles.badge} onPress={onPress} disabled={!onPress} accessibilityRole="button"
      accessibilityLabel={done ? 'Rimborsata, tocca per annullare' : 'Da rimborsare, tocca per segnarla rimborsata'}>
      <View style={[styles.eur, done ? styles.eurDone : styles.eurWait]}>
        {done
          ? <Ionicons name="checkmark" size={15} color="#fff" />
          : <Text style={styles.eurText}>€</Text>}
      </View>
      <Text style={[styles.badgeText, { color: done ? colors.green : colors.amber }]}>
        {done ? `Rimborsata ${trip.reimbursed_at!.slice(8, 10)}/${trip.reimbursed_at!.slice(5, 7)}` : 'Da rimborsare'}
      </Text>
    </TouchableOpacity>
  );
}

/** Trasferta inviata in attesa di rimborso: da quanti giorni aspetta; ambra se tanti. Si tocca per segnarla rimborsata. */
export function WaitingBadge({ trip, onPress }: { trip: Trip; onPress: () => void }) {
  const days = daysSinceSent(trip);
  const late = days !== null && days >= LATE_AFTER_DAYS;
  return (
    <TouchableOpacity style={styles.badge} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${sentLabel(days)}, tocca per segnarla rimborsata`}>
      <View style={[styles.eur, styles.eurWait]}><Text style={styles.eurText}>€</Text></View>
      <Text style={[styles.badgeText, { color: late ? colors.amber : colors.muted }]}>{sentLabel(days)}</Text>
    </TouchableOpacity>
  );
}

export function TripCard({ trip, total, count, onPress, right }: {
  trip: Trip; total: number; count: number; onPress: () => void; right?: React.ReactNode;
}) {
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.7} onPress={onPress}>
      <View style={styles.row}>
        <Text style={styles.name} numberOfLines={2}>{tripTitle(trip)}</Text>
        <Text style={styles.total}>{formatAmount(total)}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.detail}>{tripPeriod(trip)} · {count} {count === 1 ? 'spesa' : 'spese'}</Text>
        {right}
      </View>
    </TouchableOpacity>
  );
}

/** Scheda tratteggiata per le schermate vuote. */
export function EmptyCard({ icon, title, text, children }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string; children?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={26} color={colors.primary} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  block:     { backgroundColor: colors.card, borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
               paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18, marginBottom: 4 },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 18, marginBottom: 6 },
  sepLine:   { flex: 1, height: 1, backgroundColor: colors.cardBorder },
  sepText:   { fontSize: 13, fontWeight: '800', color: colors.primary },
  card:      { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder,
               padding: 16, marginHorizontal: 16, marginBottom: 10, gap: 8 },
  row:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  name:      { flex: 1, fontSize: 17, fontWeight: '700', color: colors.ink },
  total:     { fontSize: 18, fontWeight: '800', color: colors.ink },
  detail:    { flex: 1, fontSize: 13, color: colors.muted },
  badge:     { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 8, justifyContent: 'flex-end' },
  badgeText: { fontSize: 13, fontWeight: '800' },
  eur:       { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  eurWait:   { borderWidth: 2, borderColor: colors.amberLine, backgroundColor: colors.amberBg },
  eurDone:   { backgroundColor: colors.greenFill },
  eurText:   { fontSize: 14, fontWeight: '800', color: colors.amber },
  empty:     { marginHorizontal: 16, marginTop: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#9FB8B6',
               borderRadius: 18, backgroundColor: colors.card, padding: 24, alignItems: 'center' },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  emptyTitle:{ fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 12 },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 20, marginTop: 6, marginBottom: 6 },
});
