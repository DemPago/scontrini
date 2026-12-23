import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNetInfo } from '@react-native-community/netinfo';
import { Text } from './Text';
import { ProfileButton } from './ProfileButton';
import { colors } from '../lib/theme';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

// Ogni schermata ha la sua icona accanto al titolo.
const ICONS: Record<string, Icon> = {
  index: 'airplane-outline',
  archive: 'archive-outline',
  settings: 'person-outline',
  '[id]': 'location-outline',
  add: 'location-outline',
  edit: 'receipt-outline',
  limits: 'speedometer-outline',
  export: 'paper-plane-outline',
};
const ROOTS = ['index', 'archive'];

type HeaderProps = { route: { name: string }; options: { title?: string } };

/** Barra del titolo: icona e titolo al centro, indietro a sinistra, foto del profilo a destra nelle due schede principali. */
export function AppHeader({ route, options }: HeaderProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const net = useNetInfo();
  // Solo quando la rete è certamente assente: durante l'avvio il valore è ancora sconosciuto.
  const offline = net.isConnected === false;
  const name = route.name;
  const root = ROOTS.includes(name);
  const key = name.startsWith('expense/') ? (name.endsWith('add') ? 'edit' : 'edit')
    : name.startsWith('export/') ? 'export'
    : name.startsWith('trip/') ? (name.endsWith('add') ? 'add' : '[id]')
    : name;
  const icon = ICONS[key] ?? 'ellipse-outline';

  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <View style={styles.side}>
          {!root && (
            <TouchableOpacity style={styles.touch} accessibilityLabel="Indietro"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
              <Ionicons name="arrow-back" size={24} color={colors.ink} />
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.title}>
          <Ionicons name={icon} size={22} color={colors.primary} />
          <Text style={styles.titleText} numberOfLines={1}>{options.title ?? ''}</Text>
        </View>
        <View style={styles.side}>{root && <ProfileButton />}</View>
      </View>
      {offline && (
        <View style={styles.offline} accessibilityRole="alert">
          <Ionicons name="cloud-offline-outline" size={16} color={colors.amber} />
          <Text style={styles.offlineText}>Sei offline: le modifiche non si salvano finché non torna la rete.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar:       { backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.headerLine,
               elevation: 4, shadowColor: '#14262A', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 4 },
  offline:   { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.amberBg },
  offlineText:{ flex: 1, fontSize: 12, fontWeight: '700', color: colors.amber },
  row:       { height: 56, flexDirection: 'row', alignItems: 'center' },
  side:      { width: 64, alignItems: 'center', justifyContent: 'center' },
  touch:     { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title:     { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  titleText: { fontSize: 18, fontWeight: '800', color: colors.ink, flexShrink: 1 },
});
