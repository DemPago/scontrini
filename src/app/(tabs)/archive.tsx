import React, { useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useTrips } from '../../lib/useTrips';
import { formatAmount } from '../../lib/format';
import { colors } from '../../lib/theme';
import { TripCard } from '../../components/ui';

const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const BAR_HEIGHT = 80;

export default function ArchiveScreen() {
  const router = useRouter();
  const { trips, loading, load } = useTrips();
  const [picked, setPicked] = useState<number | null>(null);

  const sent  = trips.filter(t => t.status === 'closed');
  const years = [...new Set(sent.map(t => t.year))].sort((a, b) => b - a);
  const year  = picked && years.includes(picked) ? picked : years[0];
  const list  = sent.filter(t => t.year === year).sort((a, b) => b.month - a.month);

  const months = MONTHS
    .map((label, i) => ({ label, total: list.filter(t => t.month === i + 1).reduce((s, t) => s + t.total, 0) }))
    .filter(m => m.total > 0);
  const max = Math.max(...months.map(m => m.total), 1);

  if (loading) return <ActivityIndicator style={styles.center} size="large" color={colors.primary} />;

  return (
    <View style={styles.container}>
      <FlatList
        data={list}
        keyExtractor={t => t.id}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
        ListHeaderComponent={year ? (
          <>
            <View style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Totale {year}</Text>
                <Text style={styles.summaryTotal}>{formatAmount(list.reduce((s, t) => s + t.total, 0))}</Text>
              </View>
              <View style={styles.chart}>
                {months.map(m => (
                  <View key={m.label} style={styles.column}>
                    <Text style={styles.barValue}>€{Math.round(m.total)}</Text>
                    <View style={[styles.bar, { height: Math.max(6, (m.total / max) * BAR_HEIGHT) }]} />
                    <Text style={styles.barLabel}>{m.label}</Text>
                  </View>
                ))}
              </View>
            </View>
            {years.length > 1 && (
              <View style={styles.chips}>
                {years.map(y => (
                  <TouchableOpacity key={y} style={[styles.chip, y === year && styles.chipOn]} onPress={() => setPicked(y)}>
                    <Text style={[styles.chipText, y === year && styles.chipTextOn]}>{y}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        ) : undefined}
        ListEmptyComponent={<Text style={styles.empty}>Le trasferte inviate appariranno qui.</Text>}
        renderItem={({ item }) => (
          <TripCard
            trip={item} total={item.total} count={item.count}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.id } })}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.bg },
  center:       { flex: 1, justifyContent: 'center' },
  summary:      { margin: 16, backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 12 },
  summaryRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  summaryLabel: { fontSize: 14, fontWeight: '700', color: colors.muted },
  summaryTotal: { fontSize: 28, fontWeight: '800', color: colors.ink },
  chart:        { flexDirection: 'row', alignItems: 'flex-end' },
  column:       { flex: 1, alignItems: 'center', gap: 6 },
  barValue:     { fontSize: 11, fontWeight: '700', color: colors.ink },
  bar:          { width: '60%', maxWidth: 36, borderRadius: 8, backgroundColor: colors.primary },
  barLabel:     { fontSize: 11, color: colors.muted },
  chips:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  chip:         { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 22,
                  borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn:       { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText:     { fontWeight: '700', color: colors.ink },
  chipTextOn:   { color: '#fff' },
  empty:        { textAlign: 'center', color: colors.muted, fontSize: 15, marginTop: 80 },
});
