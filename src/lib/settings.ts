import { supabase, Category } from './supabase';

export interface Settings {
  limit_colazione: number | null;
  limit_pranzo: number | null;
  limit_cena: number | null;
  limit_hotel: number | null;
  car_model: string | null;
  km_rate: number | null;
}

export async function getSettings(): Promise<Settings | null> {
  const { data } = await supabase.from('user_settings').select('*').maybeSingle();
  return data;
}

export async function saveSettings(values: Partial<Settings>): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sessione scaduta');
  const { error } = await supabase.from('user_settings').upsert({ user_id: user.id, ...values });
  if (error) throw error;
}

/** Massimale della categoria: per singolo pasto, per notte per l'hotel. */
export function limitFor(settings: Settings | null, category: Category, nights: number): number | null {
  if (!settings) return null;
  if (category === 'hotel') return settings.limit_hotel && settings.limit_hotel * Math.max(nights, 1);
  if (category === 'colazione' || category === 'pranzo' || category === 'cena') return settings[`limit_${category}`];
  return null;
}
