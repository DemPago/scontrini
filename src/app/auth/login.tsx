import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Animated, Image, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '../../lib/supabase';
import { colors } from '../../lib/theme';

WebBrowser.maybeCompleteAuthSession();

type State = 'idle' | 'loading' | 'success';

export default function LoginScreen() {
  const [state, setState] = useState<State>('idle');
  const insets = useSafeAreaInsets();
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
      {state !== 'idle' && (
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressBar, { width: progressWidth }]} />
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
      <View style={styles.hero}>
        <Image source={require('../../../assets/login-hero.jpg')} style={styles.heroImage} resizeMode="cover"
          accessibilityLabel="La mascotte di Scontrini: uno scontrino sorridente" />
        <View style={[styles.brand, { top: insets.top + 12 }]}>
          <View style={styles.brandMark}><Ionicons name="receipt-outline" size={18} color="#fff" /></View>
          <Text style={styles.brandName}>Scontrini</Text>
        </View>
      </View>

      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        {state === 'success' ? (
          <View style={styles.successBox}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={styles.successTitle}>Accesso effettuato</Text>
          </View>
        ) : (
          <>
            <Text style={styles.headline}>Basta perdere giorni con gli scontrini sulla scrivania.</Text>
            <Text style={styles.subline}>Ora ci pensiamo noi.</Text>
            <View style={styles.points}>
              <Point icon="camera-outline" title="Fotografa lo scontrino" text="Importo e data si compilano da soli." />
              <Point icon="navigate-outline" title="Una trasferta alla volta" text="Tutte le spese in ordine, con i giustificativi." />
            </View>
            <TouchableOpacity
              style={[styles.googleBtn, state === 'loading' && styles.googleBtnDisabled]}
              onPress={signInWithGoogle}
              disabled={state === 'loading'}
              activeOpacity={0.85}
            >
              {state === 'loading'
                ? <>
                    <ActivityIndicator color={colors.ink} size="small" />
                    <Text style={styles.googleText}>Accesso in corso…</Text>
                  </>
                : <>
                    <Image source={require('../../../assets/google-g.png')} style={styles.googleLogo} />
                    <Text style={styles.googleText}>Accedi con Google</Text>
                  </>
              }
            </TouchableOpacity>
            <Text style={styles.legal}>
              Continuando accetti i{' '}
              <Text style={styles.legalLink} onPress={() => Linking.openURL('https://dempago.github.io/scontrini/termini.html')}>Termini d’uso</Text>
              {' '}e l’
              <Text style={styles.legalLink} onPress={() => Linking.openURL('https://dempago.github.io/scontrini/privacy.html')}>Informativa privacy</Text>.
              {'\n'}Puoi eliminare il tuo account quando vuoi dal Profilo.
            </Text>
          </>
        )}
      </View>
      </ScrollView>
    </View>
  );
}

function Point({ icon, title, text }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string }) {
  return (
    <View style={styles.point}>
      <View style={styles.pointIcon}><Ionicons name={icon} size={22} color={colors.primary} /></View>
      <View style={styles.pointBody}>
        <Text style={styles.pointTitle}>{title}</Text>
        <Text style={styles.pointText}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: '#fff' },
  progressTrack:    { position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: 'rgba(15,92,99,0.2)', zIndex: 10 },
  progressBar:      { height: 3, backgroundColor: colors.primary },
  scroll:           { flexGrow: 1 },
  hero:             { flex: 1, minHeight: 200, backgroundColor: '#8FD0B8' },
  heroImage:        { width: '100%', height: '100%' },
  brand:            { position: 'absolute', left: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff',
                      borderRadius: 22, paddingVertical: 6, paddingLeft: 8, paddingRight: 14 },
  brandMark:        { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  brandName:        { fontSize: 16, fontWeight: '800', color: colors.primary },
  sheet:            { marginTop: -28, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28,
                      paddingHorizontal: 24, paddingTop: 24 },
  headline:         { fontSize: 23, fontWeight: '800', color: colors.ink, lineHeight: 28 },
  subline:          { fontSize: 17, fontWeight: '800', color: colors.primary, marginTop: 6 },
  points:           { gap: 14, marginTop: 18, marginBottom: 20 },
  point:            { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pointIcon:        { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pointBody:        { flex: 1 },
  pointTitle:       { fontSize: 15, fontWeight: '800', color: colors.ink },
  pointText:        { fontSize: 13, color: colors.muted, lineHeight: 18 },
  googleBtn:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 52, borderRadius: 26,
                      borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  googleBtnDisabled:{ opacity: 0.8 },
  googleLogo:       { width: 22, height: 22 },
  googleText:       { fontSize: 16, fontWeight: '800', color: colors.ink },
  legalLink:        { color: colors.primary, fontWeight: '700', textDecorationLine: 'underline' },
  legal:            { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 14, lineHeight: 18 },
  successBox:       { alignItems: 'center', paddingVertical: 24, gap: 8 },
  successTitle:     { fontSize: 22, fontWeight: '800', color: colors.ink },
});
