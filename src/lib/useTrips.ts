import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { supabase, Trip } from './supabase';
import { getUser, ownerKey } from './user';

export type TripWithTotals = Trip & { total: number; count: number };

/** Tutte le trasferte dell'utente con totale e numero di spese; si ricarica a ogni ritorno sulla schermata. */
export function useTrips() {
  const [trips, setTrips]     = useState<TripWithTotals[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const user = await getUser();
      const { data, error } = await supabase
        .from('trips').select('*').eq('owner', user ? ownerKey(user) : '')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const { data: expenses, error: expError } = data.length
        ? await supabase.from('expenses').select('trip_id, amount').in('trip_id', data.map(t => t.id))
        : { data: [], error: null };
      if (expError) throw expError;
      setTrips(data.map((t: Trip) => {
        const own = expenses.filter(e => e.trip_id === t.id);
        const cents = own.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0);
        return { ...t, total: cents / 100, count: own.length };
      }));
    } catch {
      Alert.alert('Errore', 'Non riesco a caricare le trasferte. Controlla la connessione e riprova.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return { trips, loading, load };
}
