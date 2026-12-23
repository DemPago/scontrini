import { supabase, Trip } from './supabase';
import { formatDate } from './format';
import { pathsOf } from './receipts';

export const tripTitle = (t: Trip) => (t.event_name ? `${t.location} · ${t.event_name}` : t.location);

export function tripPeriod(t: Trip): string {
  if (!t.start_date) return `${String(t.month).padStart(2, '0')}/${t.year}`;
  if (!t.end_date || t.end_date === t.start_date) return formatDate(t.start_date);
  return `${formatDate(t.start_date)} – ${formatDate(t.end_date)}`;
}

const DAY = 86400000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Giorni passati dall'invio; null se la data di invio non c'è. */
export function daysSinceSent(t: Trip, now = new Date()): number | null {
  if (!t.sent_at) return null;
  return Math.max(0, Math.round((midnight(now) - midnight(new Date(t.sent_at))) / DAY));
}

/** Dopo quanti giorni senza rimborso la trasferta si segnala. */
export const LATE_AFTER_DAYS = 30;

export function sentLabel(days: number | null): string {
  if (days === null) return 'Da rimborsare';
  if (days === 0) return 'Inviata oggi';
  return days === 1 ? 'Inviata da 1 giorno' : `Inviata da ${days} giorni`;
}

/** Giorni tra invio e rimborso; null se manca una delle due date. */
export function daysToReimburse(t: Trip): number | null {
  if (!t.sent_at || !t.reimbursed_at) return null;
  const r = new Date(Number(t.reimbursed_at.slice(0, 4)), Number(t.reimbursed_at.slice(5, 7)) - 1, Number(t.reimbursed_at.slice(8, 10))).getTime();
  return Math.max(0, Math.round((r - midnight(new Date(t.sent_at))) / DAY));
}

/** Anno e mese (1-12) del rimborso, letti dal testo per non dipendere dal fuso orario. */
export const reimbursedYear  = (t: Trip) => Number(t.reimbursed_at!.slice(0, 4));
export const reimbursedMonth = (t: Trip) => Number(t.reimbursed_at!.slice(5, 7));

/** L'invio chiude la trasferta: "Inviata" è lo stato finale. */
export const tripStatus = (t: Trip) => (t.status === 'closed' ? 'Inviata' : 'In corso');

/** Elimina trasferta, spese e file collegati. Lancia un errore se qualcosa fallisce. */
export async function deleteTrip(trip: Trip): Promise<void> {
  const { data: expenses, error } = await supabase
    .from('expenses').select('id, receipt_path, expense_attachments(path)').eq('trip_id', trip.id);
  if (error) throw error;

  // Spese e allegati si cancellano a cascata con la trasferta: una sola richiesta, niente trasferte vuote.
  // I file si tolgono dopo, così un errore non lascia spese senza scontrino.
  const { error: tripError } = await supabase.from('trips').delete().eq('id', trip.id);
  if (tripError) throw tripError;

  const paths = expenses.flatMap(e => pathsOf(e));
  if (paths.length > 0) await supabase.storage.from('receipts').remove(paths);
}
