import React, { useEffect, useState } from 'react';
import * as Sentry from '@sentry/react-native';
import '../lib/sentry';
import { View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { supabase } from '../lib/supabase';
import { homeRoute } from '../lib/homeRoute';
import { AppHeader } from '../components/AppHeader';

function RootLayout() {
  const [redirectTo, setRedirectTo] = useState<string | null>(null);

  useEffect(() => {
    let current: string | null | undefined;
    const route = async (userId: string | null) => {
      // Solo quando cambia utente: i rinnovi del token non devono spostare di schermata.
      if (userId === current) return;
      current = userId;
      if (!userId) { setRedirectTo('/auth/login'); return; }
      setRedirectTo(await homeRoute(userId));
    };

    // Fuori dal callback: chiamare Supabase dentro onAuthStateChange può bloccare il client.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => route(session?.user.id ?? null), 0);
    });

    return () => subscription.unsubscribe();
  }, []);

  const [fontsLoaded, fontError] = useFonts({
    Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
  });

  useEffect(() => {
    if (redirectTo && (fontsLoaded || fontError)) router.replace(redirectTo as any);
  }, [redirectTo, fontsLoaded, fontError]);

  if (!redirectTo || (!fontsLoaded && !fontError)) return <View style={{ flex: 1, backgroundColor: '#F3F6F5' }} />;

  return (
    <>
    <StatusBar style="dark" />
    <Stack screenOptions={{ header: props => <AppHeader {...props} /> }}>
      <Stack.Screen name="(tabs)"             options={{ headerShown: false }} />
      <Stack.Screen name="trip/[id]"          options={{ title: 'Spese' }} />
      <Stack.Screen name="trip/add"           options={{ title: 'Nuova trasferta', presentation: 'modal' }} />
      <Stack.Screen name="expense/add"        options={{ title: 'Aggiungi spesa', presentation: 'modal' }} />
      <Stack.Screen name="expense/edit"       options={{ title: 'Modifica spesa', presentation: 'modal' }} />
      <Stack.Screen name="limits"             options={{ title: 'Massimali e auto' }} />
      <Stack.Screen name="export/[id]"        options={{ title: 'Invia nota spese' }} />
      <Stack.Screen name="onboarding"         options={{ headerShown: false }} />
      <Stack.Screen name="auth/login"         options={{ headerShown: false }} />
      <Stack.Screen name="auth/callback"      options={{ headerShown: false }} />
    </Stack>
    </>
  );
}

export default Sentry.wrap(RootLayout);
