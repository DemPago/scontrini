import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export const ONBOARDING_KEY = 'onboarding-v1';

/** Dove andare dopo l'accesso: la prima volta tre schermate di benvenuto, poi (al primo accesso) massimali e auto. */
export async function homeRoute(userId: string): Promise<string> {
  const { data, error } = await supabase
    .from('user_settings').select('user_id').eq('user_id', userId).maybeSingle();
  const next = !error && !data ? '/limits?first=1' : '/';
  const seen = await AsyncStorage.getItem(ONBOARDING_KEY).catch(() => 'sì');
  return seen ? next : `/onboarding?next=${encodeURIComponent(next)}`;
}
