import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, Trip, Expense } from './supabase';
import { UserProfile, ownerKey } from './user';
import { tripFileName } from './supabase';

export async function generateExcel(
  trip: Trip,
  expenses: Expense[],
  total: number,
  user: UserProfile,
): Promise<{ localPath: string; path: string } | null> {
  const cognome = user.cognome;
  const azienda = user.azienda ?? '';
  const owner   = ownerKey(user);

  const header = [
    { Data: `Dipendente: ${cognome}`, Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
    { Data: `Azienda: ${azienda}`,    Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
    { Data: `Trasferta: ${trip.name}`,Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
    { Data: '',                        Categoria: '', 'Importo (€)': '', Note: '', Scontrino: '' },
  ];

  const signedUrls: Record<string, string> = {};
  await Promise.all(expenses.map(async (e) => {
    if (e.receipt_path) {
      const { data } = await supabase.storage
        .from('receipts').createSignedUrl(e.receipt_path, 7 * 24 * 3600);
      if (data?.signedUrl) signedUrls[e.id] = data.signedUrl;
    }
  }));

  const rows = [
    ...header,
    ...expenses.map(e => ({
      Data:         e.date,
      Categoria:    e.category,
      'Importo (€)': Number(e.amount).toFixed(2),
      Note:         e.notes,
      Scontrino:    signedUrls[e.id] ?? '',
    })),
    { Data: '', Categoria: 'TOTALE', 'Importo (€)': total.toFixed(2), Note: '', Scontrino: '' },
  ];

  const ws       = XLSX.utils.json_to_sheet(rows, { skipHeader: false });
  const wb       = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Spese');
  const base64   = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
  const filename = tripFileName(trip, cognome || 'Scontrini');
  const path     = `${owner}/${filename}`;
  const localPath = `${FileSystem.cacheDirectory}${filename}`;

  await FileSystem.writeAsStringAsync(localPath, base64, { encoding: FileSystem.EncodingType.Base64 });

  const { data: { session } } = await supabase.auth.getSession();
  const uploadRes = await FileSystem.uploadAsync(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/exports/${path}`,
    localPath,
    {
      httpMethod: 'POST',
      headers: {
        Authorization: `Bearer ${session!.access_token}`,
        apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'x-upsert': 'true',
      },
    },
  );

  if (uploadRes.status >= 300) return null;

  return { localPath, path };
}
