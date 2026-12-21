import React from 'react';
import { Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { colors } from '../lib/theme';
import { CaptureMode, startCapture } from '../lib/capture';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

function Row({ icon, title, hint, onPress, primary }: { icon: Icon; title: string; hint: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable style={[styles.row, primary && styles.rowPrimary]} onPress={onPress} accessibilityRole="button">
      <View style={[styles.icon, primary && styles.iconPrimary]}>
        <Ionicons name={icon} size={22} color={primary ? '#fff' : colors.primary} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, primary && styles.onPrimary]}>{title}</Text>
        <Text style={[styles.hint, primary && styles.onPrimarySoft]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

/** Scelta di come aggiungere una spesa; con `tripId` la spesa va in quella trasferta. */
export function AddSheet({ visible, onClose, tripId }: { visible: boolean; onClose: () => void; tripId?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const start = (mode: CaptureMode) => {
    onClose();
    // Il pannello deve essersi chiuso prima di aprire fotocamera o file.
    setTimeout(() => startCapture(router, mode, tripId), 150);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Chiudi" />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.handle} />
        <View style={styles.titleRow}>
          <Text style={styles.heading}>{tripId ? 'Aggiungi a questa trasferta' : 'Cosa vuoi aggiungere?'}</Text>
          <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button">
            <Text style={styles.closeText}>Chiudi</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.section}>Spesa</Text>
        <Row primary icon="camera-outline" title="Scatta scontrino" hint="Leggo importo e data per te" onPress={() => start('camera')} />
        <Row icon="image-outline" title="Da galleria o PDF" hint="Fattura di hotel o biglietto del treno" onPress={() => start('file')} />
        <Row icon="create-outline" title="Inserisci a mano" hint="Km in auto o senza scontrino" onPress={() => start('manual')} />
        {!tripId && (
          <>
            <Text style={styles.section}>Trasferta</Text>
            <Row
              icon="location-outline" title="Nuova trasferta" hint="Luogo e date, poi aggiungi le spese"
              onPress={() => { onClose(); router.push('/trip/add'); }}
            />
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim:   { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,38,42,0.55)' },
  sheet:   { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 24,
             borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10 },
  handle:  { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: 'center', marginBottom: 12 },
  titleRow:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { flex: 1, fontSize: 18, fontWeight: '800', color: colors.ink },
  close:   { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: colors.primary, justifyContent: 'center' },
  closeText: { fontSize: 13, fontWeight: '800', color: colors.primary },
  section: { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 14, marginBottom: 8, marginLeft: 2 },
  row:     { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, padding: 10, marginBottom: 8,
             borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 16 },
  rowPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  icon:    { width: 44, height: 44, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  iconPrimary: { backgroundColor: 'rgba(255,255,255,0.18)' },
  texts:   { flex: 1 },
  title:   { fontSize: 16, fontWeight: '800', color: colors.ink },
  hint:    { fontSize: 13, color: colors.muted, marginTop: 1 },
  onPrimary: { color: '#fff' },
  onPrimarySoft: { color: 'rgba(255,255,255,0.85)' },
});
