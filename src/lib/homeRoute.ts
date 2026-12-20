import { supabase } from './supabase';

/** Dove andare dopo l'accesso: al primo si propongono massimali e auto. */
export async function homeRoute(userId: string): Promise<'/' | '/limits?first=1'> {
  const { data, error } = await supabase
    .from('user_settings').select('user_id').eq('user_id', userId).maybeSingle();
  return !error && !data ? '/limits?first=1' : '/';
}
