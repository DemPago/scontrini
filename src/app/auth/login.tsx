import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleCallbackUrl = async (url: string): Promise<void> => {
    if (url.includes('#access_token=')) {
      const fragment = url.split('#')[1];
      const params = new URLSearchParams(fragment);
      const access_token  = params.get('access_token') ?? '';
      const refresh_token = params.get('refresh_token') ?? '';
      if (!access_token) throw new Error('Token mancante nel callback URL');
      const { error: sessErr } = await supabase.auth.setSession({ access_token, refresh_token });
      if (sessErr) throw sessErr;
    } else if (url.includes('code=')) {
      const { error: exchError } = await supabase.auth.exchangeCodeForSession(url);
      if (exchError) throw exchError;
    } else {
      throw new Error(`URL non riconosciuto: ${url.substring(0, 80)}`);
    }
    // la navigazione è gestita da _layout.tsx tramite onAuthStateChange
  };

  const signInWithGoogle = async () => {
    setLoading(true);
    let deepLinkUrl: string | null = null;

    // Ascolta il deep link PRIMA di aprire il browser — cattura anche
    // i casi in cui il Custom Tab non chiude automaticamente su Android
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (url.includes('auth/callback')) deepLinkUrl = url;
    });

    try {
      const redirectTo = Linking.createURL('/auth/callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) throw error;

      const result = await WebBrowser.openAuthSessionAsync(data.url!, redirectTo);
      WebBrowser.dismissBrowser();

      const callbackUrl = result.type === 'success' ? result.url : deepLinkUrl;
      if (!callbackUrl) return;

      await handleCallbackUrl(callbackUrl);
    } catch (e: any) {
      Alert.alert('Errore', e.message ?? String(e));
    } finally {
      subscription.remove();
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.logo}>🧾</Text>
        <Text style={styles.title}>Scontrini</Text>
        <Text style={styles.heroSub}>Note spese in un tap</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Accedi al tuo account</Text>
        <Text style={styles.sub}>Usa il tuo account Google per gestire le trasferte e le note spese.</Text>
        <TouchableOpacity style={[styles.googleBtn, loading && styles.googleBtnDisabled]} onPress={signInWithGoogle} disabled={loading} activeOpacity={0.85}>
          {loading
            ? <ActivityIndicator color="#444" size="small" />
            : <>
                <View style={styles.googleLogo}>
                  <Text style={[styles.g, { color: '#4285F4' }]}>G</Text>
                  <Text style={[styles.g, { color: '#EA4335' }]}>o</Text>
                  <Text style={[styles.g, { color: '#FBBC05' }]}>o</Text>
                  <Text style={[styles.g, { color: '#4285F4' }]}>g</Text>
                  <Text style={[styles.g, { color: '#34A853' }]}>l</Text>
                  <Text style={[styles.g, { color: '#EA4335' }]}>e</Text>
                </View>
                <Text style={styles.googleText}>Accedi con Google</Text>
              </>
          }
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: '#007AFF' },
  hero:             { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo:             { fontSize: 72, marginBottom: 10 },
  title:            { fontSize: 36, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  heroSub:          { fontSize: 16, color: 'rgba(255,255,255,0.75)', marginTop: 6, fontWeight: '500' },
  card:             { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 32, paddingBottom: 48 },
  cardTitle:        { fontSize: 20, fontWeight: '700', color: '#1C1C1E', marginBottom: 8 },
  sub:              { fontSize: 14, color: '#8E8E93', lineHeight: 20, marginBottom: 28 },
  googleBtn:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F2F2F7',
                      borderRadius: 14, paddingVertical: 15, paddingHorizontal: 20, gap: 10,
                      justifyContent: 'center' },
  googleBtnDisabled:{ opacity: 0.6 },
  googleLogo:       { flexDirection: 'row' },
  g:                { fontSize: 17, fontWeight: '700' },
  googleText:       { fontSize: 16, fontWeight: '600', color: '#1C1C1E', letterSpacing: 0.1 },
});
