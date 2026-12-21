import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';

/** Tutti i file di una spesa: il primo più quelli aggiuntivi. */
export const pathsOf = (e: { receipt_path: string | null; expense_attachments?: { path: string }[] | null }) =>
  [e.receipt_path, ...(e.expense_attachments ?? []).map(a => a.path)].filter(Boolean) as string[];

export interface Attachment {
  uri: string;
  name: string;
}

export const extensionOf = (name: string) => name.split('?')[0].split('.').pop()?.toLowerCase() ?? '';

export const isImage = (name: string) => ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(extensionOf(name));

/** La lettura automatica funziona su foto e PDF. */
export const canAnalyze = (name: string) => isImage(name) || extensionOf(name) === 'pdf';

const imageType = (name: string) => {
  const ext = extensionOf(name) || 'jpg';
  return `image/${ext === 'jpg' ? 'jpeg' : ext}`;
};

const mimeType = (name: string) => (extensionOf(name) === 'pdf' ? 'application/pdf' : imageType(name));

export async function uploadReceipt(userId: string, tripId: string, file: Attachment): Promise<string> {
  const ext  = extensionOf(file.name) || 'jpg';
  const path = `${userId}/${tripId}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const blob = await (await fetch(file.uri)).blob();
  const type = isImage(file.name) ? imageType(file.name) : blob.type || `application/${ext}`;
  const { error } = await supabase.storage.from('receipts').upload(path, blob, { contentType: type });
  if (error) throw error;
  return path;
}

export async function signedReceiptUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('receipts').createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export async function downloadReceipt(path: string, localPath: string): Promise<void> {
  const { status } = await FileSystem.downloadAsync(await signedReceiptUrl(path), localPath);
  if (status !== 200) throw new Error('Download dello scontrino non riuscito');
}

/** Legge importo, data, categoria e note dallo scontrino. */
export async function analyzeReceipt(uri: string) {
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const { data, error } = await supabase.functions.invoke('analyze-receipt', {
    body: { base64, mimeType: mimeType(uri) },
  });
  if (error) {
    throw new Error(error.context?.status === 429
      ? 'Hai esaurito le letture automatiche di questo mese. Compila i campi a mano.'
      : 'Lettura automatica non riuscita. Compila i campi a mano.');
  }
  const match = (data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Scontrino non leggibile. Compila i campi a mano.');
  return JSON.parse(match[0]) as { importo?: string; data?: string; categoria?: string; note?: string; nota?: string };
}
