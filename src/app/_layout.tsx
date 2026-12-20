import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  useFonts, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { supabase } from '../lib/supabase';
import { fonts } from '../components/Text';

export default function RootLayout() {
  const [redirectTo, setRedirectTo] = useState<string | null>(null);

  useEffect(() => {
    const getRedirect = (session: unknown) => (session ? '/' : '/auth/login');

    supabase.auth.getSession().then(({ data: { session } }) => {
      setRedirectTo(getRedirect(session));
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setRedirectTo(getRedirect(session));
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
    <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.heavy }, headerShadowVisible: false }}>
      <Stack.Screen name="(tabs)"             options={{ headerShown: false }} />
      <Stack.Screen name="trip/[id]"          options={{ title: 'Spese' }} />
      <Stack.Screen name="trip/add"           options={{ title: 'Nuova trasferta', presentation: 'modal' }} />
      <Stack.Screen name="expense/add"        options={{ title: 'Aggiungi spesa', presentation: 'modal' }} />
      <Stack.Screen name="expense/edit"       options={{ title: 'Modifica spesa', presentation: 'modal' }} />
      <Stack.Screen name="export/[id]"        options={{ title: 'Invia nota spese' }} />
      <Stack.Screen name="auth/login"         options={{ headerShown: false }} />
      <Stack.Screen name="auth/callback"      options={{ headerShown: false }} />
    </Stack>
  );
}
