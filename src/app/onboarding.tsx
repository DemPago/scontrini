import React, { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { colors } from '../lib/theme';
import { ONBOARDING_KEY } from '../lib/homeRoute';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

const PAGES: { icon: Icon; title: string; text: string }[] = [
  { icon: 'camera-outline', title: 'Fotografa lo scontrino', text: 'Scatta una foto o carica un PDF: leggo io importo e data, tu controlli e salvi.' },
  { icon: 'location-outline', title: 'Una trasferta alla volta', text: 'Ogni spesa sta nella sua trasferta, con scontrini e ricevute allegati e in ordine.' },
  { icon: 'paper-plane-outline', title: 'Invia la nota spese', text: 'Preparo l’Excel e la mail con gli allegati. Poi segni quando arriva il rimborso.' },
];

/** Tre schermate di benvenuto, la prima volta dopo l'accesso. */
export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const done = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
    router.replace((next || '/') as never);
  };
  const forward = () => {
    if (last) { done(); return; }
    scroll.current?.scrollTo({ x: (page + 1) * width, animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: 16 + insets.bottom }]}>
      <View style={styles.top}>
        {!last && (
          <TouchableOpacity style={styles.skip} onPress={done} accessibilityRole="button">
            <Text style={styles.skipText}>Salta</Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll} style={styles.pages}>
        {PAGES.map(p => (
          <View key={p.title} style={[styles.page, { width }]}>
            <View style={styles.icon}><Ionicons name={p.icon} size={56} color={colors.primary} /></View>
            <Text style={styles.title}>{p.title}</Text>
            <Text style={styles.text}>{p.text}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {PAGES.map((p, i) => <View key={p.title} style={[styles.dot, i === page && styles.dotOn]} />)}
      </View>
      <TouchableOpacity style={styles.button} onPress={forward} accessibilityRole="button">
        <Text style={styles.buttonText}>{last ? 'Inizia' : 'Avanti'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: colors.card },
  top:        { height: 56, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 12 },
  skip:       { minHeight: 48, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  skipText:   { fontSize: 15, fontWeight: '800', color: colors.primary },
  pages:      { flex: 1 },
  page:       { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36, gap: 14 },
  icon:       { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title:      { fontSize: 24, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  text:       { fontSize: 16, color: colors.muted, textAlign: 'center', lineHeight: 24 },
  dots:       { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 20 },
  dot:        { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.cardBorder },
  dotOn:      { width: 24, backgroundColor: colors.primary },
  button:     { minHeight: 52, marginHorizontal: 20, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
