import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, Trip, Expense, tripFileName } from './supabase';
import { UserProfile } from './user';
import { formatDate } from './format';
import { downloadReceipt, extensionOf } from './receipts';
import { tripPeriod, tripTitle } from './trips';

/** Accenti, spazi e simboli non sono ammessi nei percorsi dello storage. */
const safeName = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_');

/** Crea l'Excel e scarica gli scontrini da allegare alla mail; conta quelli non recuperabili. */
export async function buildReport(trip: Trip, expenses: Expense[], user: UserProfile): Promise<{ attachments: string[]; missing: number }> {
  // Una cartella per trasferta: due trasferte con lo stesso nome non si sovrascrivono.
  const dir = `${FileSystem.cacheDirectory}report/${trip.id}/`;
  await FileSystem.deleteAsync(dir, { idempotent: true });
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

  const sorted = [...expenses].sort((a, b) => a.date.localeCompare(b.date));
  const receipts: string[] = [];
  let missing = 0;
  const rows: (string | number)[][] = [
    ['Dipendente', `${user.nome} ${user.cognome}`],
    ['Azienda', user.azienda],
    ['Trasferta', tripTitle(trip)],
    ['Periodo', tripPeriod(trip)],
    [],
    ['Data', 'Categoria', 'Importo (€)', 'Note', 'Allegato'],
  ];

  // Nell'Excel va il nome dell'allegato, non un link: i link scadono.
  for (const [i, e] of sorted.entries()) {
    let attachment = '';
    if (e.receipt_path) {
      attachment = `scontrino_${String(i + 1).padStart(2, '0')}_${e.date}.${extensionOf(e.receipt_path)}`;
      try {
        await downloadReceipt(e.receipt_path, `${dir}${attachment}`);
        receipts.push(`${dir}${attachment}`);
      } catch {
        attachment = 'non disponibile';
        missing++;
      }
    }
    rows.push([formatDate(e.date), e.category, Number(e.amount), e.notes, attachment]);
  }

  const total = sorted.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100;
  rows.push(['', 'TOTALE', total]);

  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 30 }, { wch: 34 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Spese');
  const base64 = XLSX.write(book, { type: 'base64', bookType: 'xlsx' });

  const filename  = safeName(tripFileName(trip, user.cognome));
  const localPath = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(localPath, base64, { encoding: FileSystem.EncodingType.Base64 });

  // Copia di archivio sul server.
  const blob = await (await fetch(localPath)).blob();
  const { error } = await supabase.storage.from('exports').upload(
    `${user.id}/${trip.id}/${filename}`, blob,
    { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', upsert: true },
  );
  if (error) throw error;

  return { attachments: [localPath, ...receipts], missing };
}
