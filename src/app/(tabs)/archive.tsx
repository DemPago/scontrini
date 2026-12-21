import React, { useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useTrips, TripWithTotals } from '../../lib/useTrips';
import { formatAmount } from '../../lib/format';
import { colors } from '../../lib/theme';
import { Block, EmptyCard, ReimbursedBadge, Separator, TripCard } from '../../components/ui';
import { ReimburseSheet } from '../../components/ReimburseSheet';

const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const MONTH_NAMES = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const BAR_HEIGHT = 80;

type Row = { kind: 'month'; key: string; label: string; total: number } | { kind: 'trip'; key: string; trip: TripWithTotals };
const sum = (trips: TripWithTotals[]) => trips.reduce((s, t) => s + t.total, 0);

export default function ArchiveScreen() {
  const router = useRouter();
  const { trips, loading, load } = useTrips();
  const [picked, setPicked] = useState<number | null>(null);
  const [reimbursing, setReimbursing] = useState<TripWithTotals | null>(null);

  const sent  = trips.filter(t => t.status === 'closed');
  const years = [...new Set(sent.map(t => t.year))].sort((a, b) => b - a);
  const year  = picked && years.includes(picked) ? picked : years[0];
  const list  = sent.filter(t => t.year === year).sort((a, b) => b.month - a.month);

  const months = MONTHS
    .map((label, i) => ({ label, total: sum(list.filter(t => t.month === i + 1)) }))
    .filter(m => m.total > 0);
  const max = Math.max(...months.map(m => m.total), 1);
  const waiting = sum(list.filter(t => !t.reimbursed_at));
  const received = sum(list.filter(t => t.reimbursed_at));

  const rows: Row[] = [];
  for (const t of list) {
    const last = rows.length ? rows[rows.length - 1] : null;
    const label = `${MONTH_NAMES[t.month - 1]} ${t.year}`;
    if (!last || (last.kind === 'trip' ? `${MONTH_NAMES[last.trip.month - 1]} ${last.trip.year}` : last.label) !== label) {
      rows.push({ kind: 'month', key: `m-${t.year}-${t.month}`, label, total: sum(list.filter(x => x.month === t.month)) });
    }
    rows.push({ kind: 'trip', key: t.id, trip: t });
  }

  if (loading) return <ActivityIndicator style={styles.center} size="large" color={colors.primary} />;

  return (
    <View style={styles.container}>
      <FlatList
        data={rows}
        contentContainerStyle={{ paddingBottom: 56 }}
        keyExtractor={r => r.key}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary} />}
        ListHeaderComponent={
          <>
            <Block>
              <Text style={styles.label}>Inviato nel {year ?? new Date().getFullYear()}</Text>
              <Text style={styles.total}>{formatAmount(sum(list))}</Text>
              {list.length > 0 && (
                <View style={styles.two}>
                  <View>
                    <Text style={styles.label}>Ancora da incassare</Text>
                    <Text style={[styles.sub, { color: colors.amber }]}>{formatAmount(waiting)}</Text>
                  </View>
                  <View>
                    <Text style={styles.label}>Già rimborsato</Text>
                    <Text style={[styles.sub, { color: colors.green }]}>{formatAmount(received)}</Text>
                  </View>
                </View>
              )}
              {months.length > 0 && (
                <View style={styles.chart}>
                  {months.map(m => (
                    <View key={m.label} style={styles.column}>
                      <Text style={styles.barValue}>€{Math.round(m.total)}</Text>
                      <View style={[styles.bar, { height: Math.max(8, (m.total / max) * BAR_HEIGHT) }]}>
                        <View style={styles.hatch}>
                          {Array.from({ length: 40 }).map((_, i) => <View key={i} style={[styles.stripe, { left: i * 7 - 60 }]} />)}
                        </View>
                      </View>
                      <Text style={styles.barLabel}>{m.label}</Text>
                    </View>
                  ))}
                </View>
              )}
              {years.length > 1 && (
                <View style={styles.chips}>
                  {years.map(y => (
                    <TouchableOpacity key={y} style={[styles.chip, y === year && styles.chipOn]} onPress={() => setPicked(y)}>
                      <Text style={[styles.chipText, y === year && styles.chipTextOn]}>{y}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </Block>
            {rows.length > 0 && <Separator label="Trasferte inviate" />}
          </>
        }
        ListEmptyComponent={
          <EmptyCard icon="archive-outline" title="Nessuna trasferta inviata"
            text="Quando invii una nota spese la trovi qui, con lo stato del rimborso." />
        }
        renderItem={({ item }) => item.kind === 'month' ? (
          <View style={styles.monthRow}>
            <Text style={styles.monthText}>{item.label}</Text>
            <Text style={styles.monthText}>{formatAmount(item.total)}</Text>
          </View>
        ) : (
          <TripCard
            trip={item.trip} total={item.trip.total} count={item.trip.count}
            onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.trip.id } })}
            right={<ReimbursedBadge trip={item.trip} onPress={() => setReimbursing(item.trip)} />}
          />
        )}
      />
      <ReimburseSheet trip={reimbursing} total={reimbursing?.total ?? 0} onClose={() => setReimbursing(null)} onDone={load} />
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: colors.bg },
  center:     { flex: 1, justifyContent: 'center' },
  label:      { fontSize: 13, fontWeight: '700', color: colors.muted },
  total:      { fontSize: 34, fontWeight: '800', color: colors.ink },
  two:        { flexDirection: 'row', gap: 28, marginTop: 6 },
  sub:        { fontSize: 18, fontWeight: '800' },
  chart:      { flexDirection: 'row', alignItems: 'flex-end', marginTop: 16 },
  column:     { flex: 1, alignItems: 'center', gap: 6 },
  barValue:   { fontSize: 11, fontWeight: '700', color: colors.ink },
  bar:        { width: '60%', maxWidth: 40, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 1.5, borderBottomWidth: 0,
                borderColor: colors.primary, backgroundColor: '#EAF4F3', overflow: 'hidden' },
  hatch:      { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  stripe:     { position: 'absolute', top: -40, width: 1.5, height: 220, backgroundColor: '#7FB8B8', transform: [{ rotate: '45deg' }] },
  barLabel:   { fontSize: 11, color: colors.muted },
  chips:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip:       { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 22,
                borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn:     { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText:   { fontWeight: '700', color: colors.ink },
  chipTextOn: { color: '#fff' },
  monthRow:   { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 20, marginTop: 12, marginBottom: 8 },
  monthText:  { fontSize: 13, fontWeight: '800', color: colors.muted },
});
