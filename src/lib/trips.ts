import { supabase, Trip } from './supabase';
import { formatDate } from './format';

export const tripTitle = (t: Trip) => (t.event_name ? `${t.location} · ${t.event_name}` : t.location);

export function tripPeriod(t: Trip): string {
  if (!t.start_date) return `${String(t.month).padStart(2, '0')}/${t.year}`;
  if (!t.end_date || t.end_date === t.start_date) return formatDate(t.start_date);
  return `${formatDate(t.start_date)} – ${formatDate(t.end_date)}`;
}

export function tripStatus(t: Trip): string {
  if (t.reimbursed_at) return 'Rimborsata';
  if (t.sent_at) return 'Inviata';
  return t.status === 'closed' ? 'Chiusa' : 'Da inviare';
}

/** Elimina trasferta, spese e file collegati. Lancia un errore se qualcosa fallisce. */
export async function deleteTrip(trip: Trip): Promise<void> {
  const { data: expenses, error } = await supabase
    .from('expenses').select('receipt_path').eq('trip_id', trip.id);
  if (error) throw error;

  // Prima le righe, poi i file: un errore non deve lasciare spese senza scontrino.
  const { error: expError } = await supabase.from('expenses').delete().eq('trip_id', trip.id);
  if (expError) throw expError;
  const { error: tripError } = await supabase.from('trips').delete().eq('id', trip.id);
  if (tripError) throw tripError;

  const paths = (expenses ?? []).map(e => e.receipt_path).filter(Boolean) as string[];
  if (paths.length > 0) await supabase.storage.from('receipts').remove(paths);
}
