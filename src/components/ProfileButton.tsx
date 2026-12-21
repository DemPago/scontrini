import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from './Text';
import { colors } from '../lib/theme';
import { useAvatar } from '../lib/useAvatar';

/** Il Profilo si apre dalla foto in alto a destra, come nelle app di Google. */
export function ProfileButton() {
  const router = useRouter();
  const { url, initials } = useAvatar();
  return (
    <TouchableOpacity style={styles.touch} accessibilityLabel="Profilo" onPress={() => router.navigate('/settings')}>
      {url
        ? <Image source={{ uri: url }} style={styles.circle} />
        : <View style={[styles.circle, styles.initials]}><Text style={styles.initialsText}>{initials || '?'}</Text></View>}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  touch:        { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  circle:       { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft },
  initials:     { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  initialsText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
