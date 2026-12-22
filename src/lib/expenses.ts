import { supabase } from './supabase';
import { Attachment, uploadReceipt } from './receipts';

/** Identificativo scelto dall'app: riprovando a salvare la stessa spesa non se ne crea una seconda. */
export function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export interface ExpenseRow {
  date: string;
  amount: number;
  category: string;
  notes: string;
  km: number | null;
  km_rate: number | null;
}

export type AttachmentItem = Attachment & { path?: string };

/**
 * Salva una spesa con i suoi allegati.
 * I file sono già nell'archivio quando la spesa viene scritta; la spesa e l'elenco degli allegati
 * invece si scrivono insieme, in una sola operazione: o tutto o niente.
 * `uploaded` ricorda i file già caricati, così un nuovo tentativo non li ricarica.
 */
export async function saveExpense(args: {
  userId: string;
  expenseId: string;
  tripId: string;
  row: ExpenseRow;
  items: AttachmentItem[];
  uploaded: Map<string, string>;
}): Promise<string[]> {
  const { userId, expenseId, tripId, row, items, uploaded } = args;

  const paths: string[] = [];
  for (const item of items) {
    let path = item.path ?? uploaded.get(item.uri);
    if (!path) {
      path = await uploadReceipt(userId, tripId, item);
      uploaded.set(item.uri, path);
    }
    paths.push(path);
  }

  const { error } = await supabase.rpc('save_expense', {
    p_id: expenseId, p_trip_id: tripId, p_row: row, p_paths: paths,
  });
  if (error) throw error;
  return paths;
}
