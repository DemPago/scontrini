import { supabase, Trip } from './supabase';
import { formatDate } from './format';
import { pathsOf } from './receipts';

export const tripTitle = (t: Trip) => (t.event_name ? `${t.location} · ${t.event_name}` : t.location);

export function tripPeriod(t: Trip): string {
  if (!t.start_date) return `${String(t.month).padStart(2, '0')}/${t.year}`;
  if (!t.end_date || t.end_date === t.start_date) return formatDate(t.start_date);
  return `${formatDate(t.start_date)} – ${formatDate(t.end_date)}`;
}

/** L'invio chiude la trasferta: "Inviata" è lo stato finale. */
export const tripStatus = (t: Trip) => (t.status === 'closed' ? 'Inviata' : 'In corso');

/** Elimina trasferta, spese e file collegati. Lancia un errore se qualcosa fallisce. */
export async function deleteTrip(trip: Trip): Promise<void> {
  const { data: expenses, error } = await supabase
    .from('expenses').select('id, receipt_path, expense_attachments(path)').eq('trip_id', trip.id);
  if (error) throw error;

  // Prima le righe, poi i file: un errore non deve lasciare spese senza scontrino.
  const { error: expError } = await supabase.from('expenses').delete().eq('trip_id', trip.id);
  if (expError) throw expError;
  const { error: tripError } = await supabase.from('trips').delete().eq('id', trip.id);
  if (tripError) throw tripError;

  const paths = expenses.flatMap(e => pathsOf(e));
  if (paths.length > 0) await supabase.storage.from('receipts').remove(paths);
}
