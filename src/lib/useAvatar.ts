import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { avatarOf, getUser } from './user';

interface Avatar { url: string | null; initials: string }

let cached: Avatar | null = null;

/** Foto e iniziali dell'utente per il pulsante Profilo; si ricordano per non sfarfallare tra una schermata e l'altra. */
export function useAvatar(): Avatar {
  const [avatar, setAvatar] = useState<Avatar>(cached ?? { url: null, initials: '' });

  useEffect(() => {
    let alive = true;
    (async () => {
      const [profile, { data: { user } }] = await Promise.all([getUser(), supabase.auth.getUser()]);
      const initials = `${profile?.nome[0] ?? ''}${profile?.cognome[0] ?? ''}`.toUpperCase() || (user?.email?.[0] ?? '').toUpperCase();
      cached = { url: avatarOf(user), initials };
      if (alive) setAvatar(cached);
    })();
    return () => { alive = false; };
  }, []);

  return avatar;
}
