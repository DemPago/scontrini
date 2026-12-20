// Elenco da GeoNames (CC BY 4.0), ordinato per popolazione: si rigenera con scripts/build-cities.py.
import data from '../assets/cities.json';

export interface Place {
  name: string;
  country?: string;
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

let index: { key: string; name: string; country: string }[] | null = null;

/** Prima i luoghi già usati, poi le città più grandi che iniziano con il testo scritto. */
export function suggestPlaces(query: string, used: string[], max = 4): Place[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  index ??= (data as string[][]).map(([name, country]) => ({ key: normalize(name), name, country }));

  const found = new Map<string, Place>();
  for (const name of used) {
    if (normalize(name).startsWith(q)) found.set(normalize(name), { name });
  }
  for (const city of index) {
    if (found.size >= max) break;
    if (city.key.startsWith(q) && !found.has(city.key)) found.set(city.key, city);
  }
  // Se è già scritto per intero non c'è niente da suggerire.
  return [...found.values()].filter(p => p.name !== query.trim()).slice(0, max);
}
