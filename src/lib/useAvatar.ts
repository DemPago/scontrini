import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { avatarOf, getUser } from './user';

interface Avatar { url: string | null; initials: string }

const EMPTY: Avatar = { url: null, initials: '' };
let current: Avatar = EMPTY;
const listeners = new Set<(avatar: Avatar) => void>();

const publish = (avatar: Avatar) => {
  current = avatar;
  listeners.forEach(listener => listener(avatar));
};

/** Rilegge foto e iniziali: va chiamata dopo aver cambiato nome o cognome. */
export async function refreshAvatar(): Promise<void> {
  try {
    const [profile, { data: { user } }] = await Promise.all([getUser(), supabase.auth.getUser()]);
    if (!user) { publish(EMPTY); return; }
    const initials = `${profile?.nome[0] ?? ''}${profile?.cognome[0] ?? ''}`.toUpperCase() || (user.email?.[0] ?? '').toUpperCase();
    publish({ url: avatarOf(user), initials });
  } catch {
    // Senza rete restano le iniziali o la foto già note.
  }
}

/** Foto e iniziali per il pulsante Profilo; cambiano con l'utente e dopo ogni modifica del profilo. */
export function useAvatar(): Avatar {
  const [avatar, setAvatar] = useState<Avatar>(current);

  useEffect(() => {
    listeners.add(setAvatar);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) publish(EMPTY);
      else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') setTimeout(refreshAvatar, 0);
    });
    refreshAvatar();
    return () => { listeners.delete(setAvatar); subscription.unsubscribe(); };
  }, []);

  return avatar;
}
