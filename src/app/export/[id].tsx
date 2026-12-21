import React, { useCallback, useState } from 'react';
import { TouchableOpacity, StyleSheet, Alert, ActivityIndicator, View } from 'react-native';
import { Text, TextInput } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as MailComposer from 'expo-mail-composer';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { supabase, Trip, Expense } from '../../lib/supabase';
import { getUser, UserProfile } from '../../lib/user';
import { buildReport } from '../../lib/report';
import { reportName } from '../../lib/fileNames';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { tripPeriod, tripTitle } from '../../lib/trips';
import { formatAmount } from '../../lib/format';
import { Block } from '../../components/ui';
import { colors } from '../../lib/theme';

const RECIPIENT_KEY = 'report.recipient';

const confirmIncomplete = (count: number) => new Promise<boolean>(resolve => {
  Alert.alert('Scontrini mancanti', `${count} scontrini non si possono scaricare. Invio senza?`, [
    { text: 'Annulla', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Invia senza', onPress: () => resolve(true) },
  ], { cancelable: false });
});

export default function SendReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [trip, setTrip]         = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [user, setUser]         = useState<UserProfile | null>(null);
  const [askProfile, setAskProfile] = useState(false);
  const [toEmail, setToEmail]   = useState('');
  const [sending, setSending]   = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(() => {
    setLoadFailed(false);
    Promise.all([
      supabase.from('trips').select('*').eq('id', id).single(),
      supabase.from('expenses').select('*, expense_attachments(path)').eq('trip_id', id),
      getUser(),
      AsyncStorage.getItem(RECIPIENT_KEY),
    ]).then(([t, e, u, recipient]) => {
      if (t.error || e.error || !u) {
        setLoadFailed(true);
        return;
      }
      setTrip(t.data);
      setExpenses(e.data);
      setUser(u);
      setAskProfile(!u.nome || !u.cognome);
      if (recipient) setToEmail(recipient);
    }).catch(() => setLoadFailed(true));
  }, [id]);

  useFocusEffect(load);

  const markSent = async () => {
    const { error } = await supabase.from('trips')
      .update({ status: 'closed', sent_at: new Date().toISOString() }).eq('id', id);
    if (error) { Alert.alert('Errore', 'Non sono riuscito ad aggiornare lo stato della trasferta.'); return; }
    router.back();
  };

  const send = async () => {
    if (!trip || !user) return;
    const profile = {
      ...user, nome: user.nome.trim(), cognome: user.cognome.trim(), azienda: user.azienda.trim(),
    };
    if (!profile.nome || !profile.cognome) {
      Alert.alert('Dati mancanti', 'Nome e cognome servono per la nota spese.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(toEmail.trim())) {
      Alert.alert('Destinatario', 'Inserisci un indirizzo email valido.');
      return;
    }
    if (!(await MailComposer.isAvailableAsync())) {
      Alert.alert('Mail non disponibile', 'Configura un account email sul telefono.');
      return;
    }

    setSending(true);
    try {
      if (askProfile) {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        const { error } = await supabase.from('profiles').upsert({ ...profile, email: authUser?.email });
        if (error) throw error;
      }
      await AsyncStorage.setItem(RECIPIENT_KEY, toEmail.trim());
      const { attachments, missing: lost } = await buildReport(trip, expenses, profile);
      if (lost > 0 && !(await confirmIncomplete(lost))) return;
      const result = await MailComposer.composeAsync({
        recipients: [toEmail.trim()],
        subject: reportName(trip, profile),
        body: `In allegato la nota spese per "${tripTitle(trip)}".`,
        attachments,
      });
      if (result.status === MailComposer.MailComposerStatus.CANCELLED) return;
      // Android non dice se la mail è partita davvero: lo chiediamo.
      // Una trasferta già inviata resta com'è: si rimanda solo la mail.
      if (trip.status === 'closed') return;
      Alert.alert('Hai inviato la mail?', 'Se sì, la trasferta passa in archivio come "Inviata".', [
        { text: 'Non ancora', style: 'cancel' },
        { text: 'Sì, inviata', onPress: markSent },
      ]);
    } catch {
      Alert.alert('Invio non riuscito', 'Controlla la connessione e riprova.');
    } finally {
      setSending(false);
    }
  };

  if (loadFailed) {
    return (
      <View style={styles.failed}>
        <Text style={styles.detail}>Non riesco a caricare la trasferta. Controlla la connessione.</Text>
        <TouchableOpacity style={styles.sendBtn} onPress={load}>
          <Ionicons name="refresh-outline" size={20} color="#fff" />
          <Text style={styles.sendText}>Riprova</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (!trip || !user) return <ActivityIndicator style={styles.center} size="large" color="#0F5C63" />;

  const total   = expenses.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100;
  const missing = expenses.filter(e => !e.receipt_path && e.category !== 'auto').length;
  const field = (key: 'nome' | 'cognome', label: string) => (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} value={user[key]} onChangeText={v => setUser({ ...user, [key]: v })} />
    </>
  );

  return (
    <KeyboardScreen
      style={styles.container}
      footer={
        <TouchableOpacity style={[styles.sendBtn, (sending || expenses.length === 0) && { opacity: 0.5 }]} onPress={send} disabled={sending || expenses.length === 0}>
          {sending
            ? <ActivityIndicator color="#fff" />
            : <><Ionicons name="send-outline" size={20} color="#fff" /><Text style={styles.sendText}>Prepara la mail</Text></>
          }
        </TouchableOpacity>
      }
    >
      <Block>
        <Text style={styles.detail}>{tripTitle(trip)} · {tripPeriod(trip)}</Text>
        <Text style={styles.total}>{formatAmount(total)}</Text>
        <Text style={styles.detail}>{expenses.length} {expenses.length === 1 ? 'spesa' : 'spese'}</Text>
        {missing > 0 && (
          <Text style={styles.warnBox}>{missing === 1 ? '1 spesa senza prova di pagamento allegata' : `${missing} spese senza prova di pagamento allegata`}</Text>
        )}
      </Block>

      <View style={styles.content}>
        {askProfile && <>{field('nome', 'Nome')}{field('cognome', 'Cognome')}</>}

        <Text style={styles.label}>Destinatario</Text>
        <TextInput
          style={styles.input}
          value={toEmail}
          onChangeText={setToEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="amministrazione@azienda.it"
        />
        <Text style={styles.note}>Alla mail vengono allegati il file Excel e gli scontrini.</Text>
        {trip.files_removed_at && <Text style={styles.warnBox}>Gli allegati di questa trasferta sono già stati rimossi.</Text>}
        <View style={styles.attention}>
          <Text style={styles.attentionTitle}>Attenzione: l’app cancella gli allegati 6 mesi dopo l’invio.</Text>
          <Text style={styles.attentionText}>Conserva la mail: è la tua copia.</Text>
        </View>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center:    { flex: 1, justifyContent: 'center' },
  failed:    { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: colors.bg },
  content:   { padding: 16 },
  name:      { fontSize: 18, fontWeight: '700', color: colors.ink },
  detail:    { fontSize: 13, fontWeight: '700', color: colors.muted },
  total:     { fontSize: 36, fontWeight: '800', color: colors.ink },
  warnBox:   { backgroundColor: colors.amberBg, borderWidth: 1, borderColor: colors.amberLine, color: colors.warnInk, fontWeight: '700',
               borderRadius: 12, padding: 10, fontSize: 13, marginTop: 10, overflow: 'hidden' },
  label:     { fontSize: 11, fontWeight: '800', color: colors.muted, marginTop: 16, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  input:     { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, fontSize: 16, color: colors.ink },
  note:      { backgroundColor: colors.primarySoft, color: colors.primary, fontWeight: '600', borderRadius: 14, padding: 12, fontSize: 13, marginTop: 12, overflow: 'hidden' },
  attention: { backgroundColor: colors.amberBg, borderWidth: 1, borderColor: colors.amberLine, borderRadius: 14, padding: 14, marginTop: 28 },
  attentionTitle: { color: colors.warnInk, fontWeight: '800', fontSize: 14, lineHeight: 20 },
  attentionText:  { color: colors.warnInk, fontSize: 13, marginTop: 2 },
  sendBtn:   { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, backgroundColor: colors.primary, borderRadius: 26, height: 52 },
  sendText:  { color: '#fff', fontSize: 16, fontWeight: '800' },
});
