import { supabase } from './supabase';

export interface UserProfile {
  id: string;
  nome: string;
  cognome: string;
  azienda: string;
}

export async function getUser(): Promise<UserProfile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from('profiles').select('nome, cognome, azienda').eq('id', user.id).maybeSingle();
  // Il profilo può non esistere ancora: si compila al primo invio della nota spese.
  return { id: user.id, nome: profile?.nome ?? '', cognome: profile?.cognome ?? '', azienda: profile?.azienda ?? '' };
}

export function ownerKey(profile: UserProfile): string {
  return profile.id;
}

/** La foto del profilo Google, se c'è. */
export function avatarOf(authUser: { user_metadata?: Record<string, any>; identities?: { provider: string; identity_data?: Record<string, any> }[] } | null | undefined): string | null {
  const meta = authUser?.user_metadata ?? {};
  const google = authUser?.identities?.find(i => i.provider === 'google')?.identity_data ?? {};
  return meta.avatar_url ?? meta.picture ?? google.avatar_url ?? google.picture ?? null;
}
