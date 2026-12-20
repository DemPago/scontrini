import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Animated } from 'react-native';
import { Text } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '../../lib/supabase';

WebBrowser.maybeCompleteAuthSession();

type State = 'idle' | 'loading' | 'success';

export default function LoginScreen() {
  const [state, setState] = useState<State>('idle');
  const progressAnim = useState(() => new Animated.Value(0))[0];

  const startProgress = () => {
    progressAnim.setValue(0);
    Animated.timing(progressAnim, {
      toValue: 0.85,
      duration: 8000,
      useNativeDriver: false,
    }).start();
  };

  const completeProgress = () => {
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: false,
    }).start();
  };

  const handleCallbackUrl = async (url: string): Promise<void> => {
    if (url.includes('#access_token=')) {
      const fragment = url.split('#')[1];
      const params = new URLSearchParams(fragment);
      const access_token  = params.get('access_token') ?? '';
      const refresh_token = params.get('refresh_token') ?? '';
      if (!access_token) throw new Error('Token mancante nel callback URL');
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
    } else if (url.includes('code=')) {
      const { error } = await supabase.auth.exchangeCodeForSession(url);
      if (error) throw error;
    } else {
      throw new Error(`URL non riconosciuto: ${url.substring(0, 80)}`);
    }
  };

  const signInWithGoogle = async () => {
    setState('loading');
    startProgress();
    let deepLinkUrl: string | null = null;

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
      if (!callbackUrl) { setState('idle'); return; }

      await handleCallbackUrl(callbackUrl);
      completeProgress();
      setState('success');
      // _layout.tsx gestisce il redirect tramite onAuthStateChange
    } catch (e: any) {
      Alert.alert('Errore', e.message ?? String(e));
      setState('idle');
    } finally {
      subscription.remove();
    }
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      {/* Progress bar */}
      {state !== 'idle' && (
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressBar, { width: progressWidth }]} />
        </View>
      )}

      <View style={styles.hero}>
        <Text style={styles.logo}>🧾</Text>
        <Text style={styles.title}>Scontrini</Text>
        <Text style={styles.heroSub}>Note spese in un tap</Text>
      </View>

      <View style={styles.card}>
        {state === 'success' ? (
          <View style={styles.successBox}>
            <Ionicons name="checkmark-circle" size={48} color="#34C759" />
            <Text style={styles.successTitle}>Accesso effettuato!</Text>
            <Text style={styles.successSub}>Benvenuto su Scontrini</Text>
          </View>
        ) : (
          <>
            <Text style={styles.cardTitle}>Accedi al tuo account</Text>
            <Text style={styles.sub}>Usa il tuo account Google per gestire le trasferte e le note spese.</Text>
            <TouchableOpacity
              style={[styles.googleBtn, state === 'loading' && styles.googleBtnDisabled]}
              onPress={signInWithGoogle}
              disabled={state === 'loading'}
              activeOpacity={0.85}
            >
              {state === 'loading'
                ? <>
                    <ActivityIndicator color="#444" size="small" />
                    <Text style={styles.googleText}>Accesso in corso…</Text>
                  </>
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
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: '#0F5C63' },
  progressTrack:    { position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.3)', zIndex: 10 },
  progressBar:      { height: 3, backgroundColor: '#fff' },
  hero:             { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo:             { fontSize: 72, marginBottom: 10 },
  title:            { fontSize: 36, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  heroSub:          { fontSize: 16, color: 'rgba(255,255,255,0.75)', marginTop: 6, fontWeight: '500' },
  card:             { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 32, paddingBottom: 48 },
  cardTitle:        { fontSize: 20, fontWeight: '700', color: '#14262A', marginBottom: 8 },
  sub:              { fontSize: 14, color: '#526368', lineHeight: 20, marginBottom: 28 },
  googleBtn:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F6F5',
                      borderRadius: 14, paddingVertical: 15, paddingHorizontal: 20, gap: 10, justifyContent: 'center' },
  googleBtnDisabled:{ opacity: 0.8 },
  googleLogo:       { flexDirection: 'row' },
  g:                { fontSize: 17, fontWeight: '700' },
  googleText:       { fontSize: 16, fontWeight: '600', color: '#14262A', letterSpacing: 0.1 },
  successBox:       { alignItems: 'center', paddingVertical: 16, gap: 8 },
  successTitle:     { fontSize: 22, fontWeight: '700', color: '#14262A' },
  successSub:       { fontSize: 15, color: '#526368' },
});
