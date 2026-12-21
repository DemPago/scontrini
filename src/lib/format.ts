const pad = (n: number) => String(n).padStart(2, '0');

/** Data locale in formato YYYY-MM-DD (toISOString userebbe l'ora UTC). */
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISODate = (iso: string) => new Date(`${iso}T12:00:00`);

export const formatDate = (iso: string) => iso.split('-').reverse().join('/');

export const formatAmount = (n: number) => `€${n.toFixed(2).replace('.', ',')}`;

/** "12,50" → 12.5; NaN se non è un importo positivo. */
/** Chilometri con al massimo un decimale, come li conserva il database. */
export function parseKm(value: string): number {
  const text = value.trim().replace(',', '.');
  return /^\d+(\.\d)?$/.test(text) && Number(text) > 0 ? Number(text) : NaN;
}

export function parseAmount(value: string): number {
  const text = value.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(text) && Number(text) > 0 ? Number(text) : NaN;
}
