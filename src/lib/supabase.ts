import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const supabaseUrl  = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseKey  = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export const CATEGORIES = [
  'colazione', 'pranzo', 'cena', 'treno_aereo', 'taxi', 'mezzi', 'parcheggio', 'auto', 'hotel', 'altro',
] as const;
// "trasporto" è la vecchia categoria unica: resta leggibile, non si propone più.
export type Category = typeof CATEGORIES[number] | 'trasporto';
export const CATEGORY_LABEL: Record<Category, string> = {
  colazione: 'Colazione', pranzo: 'Pranzo', cena: 'Cena', treno_aereo: 'Treno/aereo', taxi: 'Taxi',
  mezzi: 'Mezzi pubblici', parcheggio: 'Parcheggio', auto: 'Auto (km)', hotel: 'Hotel', altro: 'Altro',
  trasporto: 'Trasporto',
};


export interface Trip {
  id: string;
  created_at: string;
  name: string;
  slug: string;
  location: string;
  year: number;
  month: number;
  event_name: string | null;
  status: 'open' | 'closed';
  excel_url: string | null;
  start_date: string | null;
  end_date: string | null;
  sent_at: string | null;
  reimbursed_at: string | null;
  manager: string | null;
  origin: string | null;
  files_removed_at: string | null;
}

export interface Expense {
  id: string;
  created_at: string;
  trip_id: string;
  date: string;
  amount: number;
  category: Category;
  notes: string;
  receipt_path: string | null;
  km: number | null;
  km_rate: number | null;
}

export function tripLabel(t: Pick<Trip, 'location' | 'year' | 'month' | 'event_name'>): string {
  const m = String(t.month).padStart(2, '0');
  const parts = [t.location, `${t.year}`, m];
  if (t.event_name) parts.push(t.event_name);
  return parts.join('_');
}

export function tripFileName(t: Pick<Trip, 'location' | 'year' | 'month' | 'event_name'>, cognome?: string): string {
  return `${cognome ?? 'Scontrini'}_${tripLabel(t)}.xlsx`;
}
