import React, { useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useTrips, TripWithTotals } from '../../lib/useTrips';
import { formatAmount } from '../../lib/format';
import { colors } from '../../lib/theme';
import { Block, EmptyCard, Separator, TripCard, WaitingBadge } from '../../components/ui';
import { ReimburseSheet } from '../../components/ReimburseSheet';

const sum = (trips: TripWithTotals[]) => trips.reduce((s, t) => s + t.total, 0);

type Row =
  | { kind: 'sep'; key: string; label: string }
  | { kind: 'empty'; key: string }
  | { kind: 'trip'; key: string; trip: TripWithTotals; waiting: boolean };

export default function TripsScreen() {
  const router = useRouter();
  const { trips, loading, load } = useTrips();
  const [reimbursing, setReimbursing] = useState<TripWithTotals | null>(null);

  const open    = trips.filter(t => t.status === 'open');
  // Le più vecchie per prime: sono quelle da sollecitare.
  const waiting = trips.filter(t => t.status === 'closed' && !t.reimbursed_at)
    .sort((a, b) => (a.sent_at ?? '').localeCompare(b.sent_at ?? ''));

  const rows: Row[] = [];
  if (waiting.length > 0 || open.length > 0) rows.push({ kind: 'sep', key: 's-open', label: 'In corso' });
  if (open.length === 0) rows.push({ kind: 'empty', key: 'empty' });
  open.forEach(t => rows.push({ kind: 'trip', key: t.id, trip: t, waiting: false }));
  if (waiting.length > 0) {
    rows.push({ kind: 'sep', key: 's-wait', label: 'In attesa di rimborso' });
    waiting.forEach(t => rows.push({ kind: 'trip', key: t.id, trip: t, waiting: true }));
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
          <Block>
            <Text style={styles.label}>Da inviare</Text>
            <Text style={styles.amount}>{formatAmount(sum(open))}</Text>
            <View style={styles.two}>
              <View>
                <Text style={styles.label}>{open.length === 1 ? 'Trasferta in corso' : 'Trasferte in corso'}</Text>
                <Text style={styles.sub}>{open.length}</Text>
              </View>
              <View>
                <Text style={styles.label}>In attesa di rimborso</Text>
                <Text style={[styles.sub, waiting.length > 0 && { color: colors.amber }]}>{formatAmount(sum(waiting))}</Text>
              </View>
            </View>
          </Block>
        }
        renderItem={({ item }) => {
          if (item.kind === 'sep') return <Separator label={item.label} />;
          if (item.kind === 'empty') {
            return (
              <EmptyCard icon="location-outline" title="Nessuna trasferta in corso"
                text="Crea una trasferta, poi aggiungi le spese fotografando gli scontrini.">
                <TouchableOpacity style={styles.createBtn} onPress={() => router.push('/trip/add')}>
                  <Text style={styles.createText}>Crea trasferta</Text>
                </TouchableOpacity>
              </EmptyCard>
            );
          }
          return (
            <TripCard
              trip={item.trip} total={item.trip.total} count={item.trip.count}
              onPress={() => router.push({ pathname: '/trip/[id]', params: { id: item.trip.id } })}
              right={item.waiting ? <WaitingBadge trip={item.trip} onPress={() => setReimbursing(item.trip)} /> : undefined}
            />
          );
        }}
      />
      <ReimburseSheet trip={reimbursing} total={reimbursing?.total ?? 0} onClose={() => setReimbursing(null)} onDone={load} />
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: colors.bg },
  center:     { flex: 1, justifyContent: 'center' },
  label:      { fontSize: 13, fontWeight: '700', color: colors.muted },
  amount:     { fontSize: 36, fontWeight: '800', color: colors.ink },
  two:        { flexDirection: 'row', gap: 32, marginTop: 8 },
  sub:        { fontSize: 18, fontWeight: '800', color: colors.ink },
  createBtn:  { minHeight: 48, minWidth: 200, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  createText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
