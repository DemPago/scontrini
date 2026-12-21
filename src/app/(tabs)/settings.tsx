import React, { useCallback, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Image, Platform } from 'react-native';
import { Text, TextInput } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { avatarOf, getUser, UserProfile } from '../../lib/user';
import { refreshAvatar } from '../../lib/useAvatar';
import { KeyboardScreen } from '../../components/KeyboardScreen';

const SUPPORT_EMAIL = 'demferraro@gmail.com';

export default function SettingsScreen() {
  const router = useRouter();
  const [user, setUser]       = useState<UserProfile | null>(null);
  const [nome, setNome]       = useState('');
  const [cognome, setCognome] = useState('');
  const [azienda, setAzienda] = useState('');
  const [email, setEmail]     = useState('');
  const [editing, setEditing]   = useState(false);
  const [saving, setSaving]     = useState(false);
  const [loading, setLoading]   = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [reads, setReads]       = useState<{ used: number; limit: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const u = await getUser();
    if (u) {
      setUser(u);
      setNome(u.nome);
      setCognome(u.cognome);
      setAzienda(u.azienda ?? '');
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    setEmail(authUser?.email ?? '');
    setAvatarUrl(avatarOf(authUser));
    setLoading(false);

    // Letture automatiche del mese: se non si riescono a leggere, la riga non compare.
    const month = new Date().toISOString().slice(0, 7) + '-01';
    const [usage, config] = await Promise.all([
      supabase.from('ai_usage').select('used').eq('month', month).maybeSingle(),
      supabase.from('app_config').select('value').eq('key', 'ai_monthly_limit').maybeSingle(),
    ]);
    const limit = Number(config.data?.value);
    setReads(!config.error && !usage.error && limit > 0 ? { used: usage.data?.used ?? 0, limit } : null);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!nome.trim() || !cognome.trim()) {
      Alert.alert('Campi mancanti', 'Nome e cognome sono obbligatori.');
      return;
    }
    setSaving(true);
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const { error } = await supabase.from('profiles').upsert({
      id: authUser!.id,
      email,
      nome: nome.trim(),
      cognome: cognome.trim(),
      azienda: azienda.trim(),
    });
    setSaving(false);
    if (error) { Alert.alert('Errore', error.message); return; }
    setEditing(false);
    refreshAvatar();
    load();
  };

  const reportProblem = () => {
    const subject = encodeURIComponent(`Scontrini ${Constants.expoConfig?.version ?? ''} - segnalazione`);
    const body = encodeURIComponent(`Cosa stavo facendo:\n\nCosa è successo:\n\nTelefono Android ${Platform.Version}`);
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`)
      .catch(() => Alert.alert('Mail non disponibile', `Scrivi a ${SUPPORT_EMAIL}.`));
  };

  const logout = () => {
    Alert.alert('Esci', 'Vuoi uscire dall\'account?', [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Esci', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ]);
  };

  const doDelete = async () => {
    setDeleting(true);
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) {
      setDeleting(false);
      Alert.alert('Errore', 'Eliminazione non riuscita. Riprova più tardi.');
      return;
    }
    // L'utente non esiste più sul server: basta chiudere la sessione locale.
    await supabase.auth.signOut({ scope: 'local' });
  };

  const deleteAccount = () => {
    Alert.alert(
      'Elimina account',
      'Verranno eliminati definitivamente profilo, trasferte, spese, scontrini ed export. L\'operazione non si può annullare.',
      [
        { text: 'Annulla', style: 'cancel' },
        { text: 'Elimina', style: 'destructive', onPress: doDelete },
      ],
    );
  };

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#0F5C63" />;

  const initials = user ? `${user.nome[0] ?? ''}${user.cognome[0] ?? ''}`.toUpperCase() : '?';

  return (
    <KeyboardScreen style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.avatarSection}>
        {avatarUrl
          ? <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
          : <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
        }
        <Text style={styles.fullName}>{user?.nome} {user?.cognome}</Text>
        <Text style={styles.emailText}>{email}</Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>I tuoi dati</Text>
          {!editing && (
            <TouchableOpacity onPress={() => setEditing(true)}>
              <Text style={styles.editBtn}>Modifica</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          <Row label="Nome" value={nome} editing={editing} onChangeText={setNome} />
          <Divider />
          <Row label="Cognome" value={cognome} editing={editing} onChangeText={setCognome} />
          <Divider />
          <Row label="Azienda (facoltativa)" value={azienda} editing={editing} onChangeText={setAzienda} />
        </View>

        {editing && (
          <View style={styles.editActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => { setEditing(false); load(); }}>
              <Text style={styles.cancelBtnText}>Annulla</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>Salva</Text>
              }
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.section}>
        {reads && (
          <View style={[styles.logoutBtn, { marginBottom: 10 }]}>
            <Ionicons name="sparkles-outline" size={20} color="#0F5C63" />
            <Text style={[styles.logoutText, { color: '#14262A' }]}>
              Letture automatiche: {reads.used} di {reads.limit} questo mese
            </Text>
          </View>
        )}
        <TouchableOpacity style={styles.logoutBtn} onPress={() => router.push('/limits')}>
          <Ionicons name="speedometer-outline" size={20} color="#0F5C63" />
          <Text style={[styles.logoutText, { color: '#0F5C63' }]}>Massimali e auto</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.logoutBtn, { marginTop: 10 }]} onPress={reportProblem}>
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#0F5C63" />
          <Text style={[styles.logoutText, { color: '#0F5C63' }]}>Segnala un problema</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color="#B3261E" />
          <Text style={styles.logoutText}>Esci dall&apos;account</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteBtn} onPress={deleteAccount} disabled={deleting}>
          {deleting
            ? <ActivityIndicator color="#B3261E" size="small" />
            : <Text style={styles.deleteText}>Elimina account</Text>
          }
        </TouchableOpacity>
        <Text style={styles.credits}>Elenco delle città: GeoNames.org, licenza CC BY 4.0</Text>
      </View>
    </KeyboardScreen>
  );
}

function Row({ label, value, editing, onChangeText }: {
  label: string; value: string; editing: boolean; onChangeText: (v: string) => void;
}) {
  return (
    <View style={rowStyles.row}>
      <Text style={rowStyles.label}>{label}</Text>
      {editing
        ? <TextInput style={rowStyles.input} value={value} onChangeText={onChangeText} placeholder={label} />
        : <Text style={rowStyles.value}>{value || '—'}</Text>
      }
    </View>
  );
}

function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: '#E6ECEB', marginLeft: 16 }} />;
}

const rowStyles = StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  label: { fontSize: 15, color: '#14262A', width: 80 },
  value: { flex: 1, fontSize: 15, color: '#526368', textAlign: 'right' },
  input: { flex: 1, fontSize: 15, color: '#14262A', textAlign: 'right' },
});

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#F3F6F5' },
  center:       { flex: 1, justifyContent: 'center' },
  content:      { paddingBottom: 40 },
  avatarSection:{ alignItems: 'center', paddingTop: 32, paddingBottom: 24 },
  avatar:       { width: 80, height: 80, borderRadius: 40, backgroundColor: '#0F5C63',
                  alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarImg:    { width: 80, height: 80, borderRadius: 40, marginBottom: 12 },
  avatarText:   { color: '#fff', fontSize: 28, fontWeight: '700' },
  fullName:     { fontSize: 20, fontWeight: '700', color: '#14262A' },
  emailText:    { fontSize: 14, color: '#526368', marginTop: 4 },
  section:      { marginTop: 24, paddingHorizontal: 16 },
  sectionHeader:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#526368', textTransform: 'uppercase', letterSpacing: 0.5 },
  editBtn:      { fontSize: 15, color: '#0F5C63', fontWeight: '500' },
  card:         { backgroundColor: '#fff', borderRadius: 12, overflow: 'hidden',
                  shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  editActions:  { flexDirection: 'row', gap: 10, marginTop: 12 },
  cancelBtn:    { flex: 1, backgroundColor: '#E6ECEB', borderRadius: 12, padding: 14, alignItems: 'center' },
  cancelBtnText:{ fontSize: 15, fontWeight: '600', color: '#3A3A3C' },
  saveBtn:      { flex: 1, backgroundColor: '#0F5C63', borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtnText:  { fontSize: 15, fontWeight: '700', color: '#fff' },
  logoutBtn:    { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12,
                  padding: 16, gap: 10,
                  shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  logoutText:   { fontSize: 15, fontWeight: '600', color: '#B3261E' },
  credits:      { textAlign: 'center', fontSize: 11, color: '#526368', marginTop: 16 },
  deleteBtn:    { alignItems: 'center', padding: 16, marginTop: 8 },
  deleteText:   { fontSize: 14, color: '#B3261E', textDecorationLine: 'underline' },
});
