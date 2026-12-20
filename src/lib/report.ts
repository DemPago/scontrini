import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import { Trip, Expense, tripFileName, CATEGORY_LABEL } from './supabase';
import { UserProfile } from './user';
import { formatDate } from './format';
import { downloadReceipt, extensionOf, pathsOf } from './receipts';
import { tripPeriod, tripTitle } from './trips';

/** Accenti, spazi e simboli non sono ammessi nei percorsi dello storage. */
const safeName = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_');

/** Crea l'Excel e scarica gli scontrini da allegare alla mail; conta quelli non recuperabili. */
export async function buildReport(
  trip: Trip, expenses: (Expense & { expense_attachments?: { path: string }[] })[], user: UserProfile,
): Promise<{ attachments: string[]; missing: number }> {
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
    ...(trip.manager ? [['Responsabile', trip.manager]] : []),
    ['Trasferta', tripTitle(trip)],
    ...(trip.origin ? [['Partenza da', trip.origin]] : []),
    ['Periodo', tripPeriod(trip)],
    [],
    ['Data', 'Categoria', 'Importo (€)', 'Note', 'Allegati'],
  ];

  // Nell'Excel va il nome degli allegati, non un link: i link scadono.
  const cents: Record<string, number> = {};
  for (const [i, e] of sorted.entries()) {
    const names: string[] = [];
    for (const [j, path] of pathsOf(e).entries()) {
      const name = `scontrino_${String(i + 1).padStart(2, '0')}${j ? `_${j + 1}` : ''}_${e.date}.${extensionOf(path)}`;
      try {
        await downloadReceipt(path, `${dir}${name}`);
        receipts.push(`${dir}${name}`);
        names.push(name);
      } catch {
        names.push('non disponibile');
        missing++;
      }
    }
    const km = e.km ? `${e.km} km × €${e.km_rate}` : '';
    const label = CATEGORY_LABEL[e.category];
    cents[label] = (cents[label] ?? 0) + Math.round(Number(e.amount) * 100);
    rows.push([formatDate(e.date), label, Number(e.amount), [km, e.notes].filter(Boolean).join(' - '), names.join(', ')]);
  }

  const total = Object.values(cents).reduce((s, c) => s + c, 0) / 100;
  rows.push(['', 'TOTALE', total], [], ['Totali per categoria']);
  for (const [label, value] of Object.entries(cents)) rows.push([label, '', value / 100]);

  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 30 }, { wch: 34 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Spese');
  const base64 = XLSX.write(book, { type: 'base64', bookType: 'xlsx' });

  const filename  = safeName(tripFileName(trip, user.cognome));
  const localPath = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(localPath, base64, { encoding: FileSystem.EncodingType.Base64 });

  return { attachments: [localPath, ...receipts], missing };
}
