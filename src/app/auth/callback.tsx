import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { homeRoute } from '../../lib/homeRoute';

export default function AuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  useEffect(() => {
    const code = params.code as string | undefined;
    if (!code) { router.replace('/auth/login'); return; }

    supabase.auth.exchangeCodeForSession(
      `${window.location?.href ?? ''}` || `scontrini://auth/callback?code=${code}`
    ).then(async ({ data }) => {
      // Il codice può essere già stato usato dalla schermata di accesso: conta se c'è la sessione.
      const session = data.session ?? (await supabase.auth.getSession()).data.session;
      router.replace(session ? await homeRoute(session.user.id) : '/auth/login');
    });
  }, [params.code, router]);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3F6F5' }}>
      <ActivityIndicator size="large" color="#0F5C63" />
    </View>
  );
}
