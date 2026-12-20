import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from './Text';
import { colors } from '../lib/theme';
import { Trip } from '../lib/supabase';
import { tripPeriod, tripStatus, tripTitle } from '../lib/trips';
import { formatAmount } from '../lib/format';

export function StatusPill({ status }: { status: string }) {
  return <Text style={styles.pill}>{status}</Text>;
}

export function TripCard({ trip, total, count, onPress, onLongPress }: {
  trip: Trip; total: number; count: number; onPress: () => void; onLongPress?: () => void;
}) {
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.7} onPress={onPress} onLongPress={onLongPress}>
      <View style={styles.row}>
        <Text style={styles.name} numberOfLines={2}>{tripTitle(trip)}</Text>
        <Text style={styles.total}>{formatAmount(total)}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.detail}>{tripPeriod(trip)} · {count} {count === 1 ? 'spesa' : 'spese'}</Text>
        <StatusPill status={tripStatus(trip)} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill:   { backgroundColor: colors.primarySoft, color: colors.primaryInk, fontSize: 12, fontWeight: '700',
            paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  card:   { backgroundColor: colors.card, borderRadius: 18, padding: 16, marginHorizontal: 16, marginBottom: 10, gap: 8 },
  row:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  name:   { flex: 1, fontSize: 17, fontWeight: '700', color: colors.ink },
  total:  { fontSize: 18, fontWeight: '800', color: colors.ink },
  detail: { flex: 1, fontSize: 13, color: colors.muted },
});
