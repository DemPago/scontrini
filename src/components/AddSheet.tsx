import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { colors } from '../lib/theme';
import { CaptureMode, startCapture } from '../lib/capture';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

function Row({ icon, title, hint, onPress, first }: { icon: Icon; title: string; hint: string; onPress: () => void; first?: boolean }) {
  return (
    <Pressable style={[styles.row, !first && styles.rowLine]} onPress={onPress} accessibilityRole="button">
      <View style={styles.icon}><Ionicons name={icon} size={22} color={colors.primary} /></View>
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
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
        <Text style={styles.heading}>{tripId ? 'Aggiungi a questa trasferta' : 'Cosa vuoi aggiungere?'}</Text>
        <Row first icon="camera-outline" title="Scatta scontrino" hint="Leggo importo e data per te" onPress={() => start('camera')} />
        <Row icon="image-outline" title="Da galleria o PDF" hint="Fattura di hotel o biglietto del treno" onPress={() => start('file')} />
        <Row icon="create-outline" title="Inserisci a mano" hint="Per i km in auto o senza giustificativo" onPress={() => start('manual')} />
        {!tripId && (
          <Row
            icon="location-outline" title="Nuova trasferta" hint="Luogo e date, poi aggiungi le spese"
            onPress={() => { onClose(); router.push('/trip/add'); }}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim:   { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,38,42,0.5)' },
  sheet:   { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 28,
             borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  handle:  { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, alignSelf: 'center', marginBottom: 12 },
  heading: { fontSize: 18, fontWeight: '800', color: colors.ink, paddingHorizontal: 4, paddingBottom: 8 },
  row:     { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8, paddingHorizontal: 4 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  icon:    { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  texts:   { flex: 1 },
  title:   { fontSize: 16, fontWeight: '800', color: colors.ink },
  hint:    { fontSize: 13, color: colors.muted, marginTop: 1 },
});
