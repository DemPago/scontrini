import React, { useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Text } from './Text';
import { AddSheet } from './AddSheet';
import { colors } from '../lib/theme';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type Icon = React.ComponentProps<typeof Ionicons>['name'];

const TABS: Record<string, { label: string; icon: Icon }> = {
  index:   { label: 'Trasferte', icon: 'airplane-outline' },
  archive: { label: 'Archivio', icon: 'archive-outline' },
};

/** Trasferte e Archivio ai lati; il pulsante "Aggiungi" al centro solo in Trasferte. Il Profilo sta in alto, nella foto. */
export function TabBar({ state, navigateToTab, insets }: TabBarProps) {
  const [adding, setAdding] = useState(false);
  const active = state.routes[state.index]?.name;

  const tab = (name: 'index' | 'archive') => {
    const route = state.routes.find(r => r.name === name);
    if (!route) return null;
    const on = active === name;
    const { label, icon } = TABS[name];
    return (
      <Pressable style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => navigateToTab(route.key)}>
        <View style={[styles.pill, on && styles.pillOn]}>
          <Ionicons name={icon} size={22} color={on ? colors.primary : colors.muted} />
        </View>
        <Text style={[styles.label, on && styles.labelOn]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) + 6 }]}>
      {tab('index')}
      {/* Il + c'è solo dove si aggiunge qualcosa: nell'Archivio e nel Profilo non serve. */}
      {active === 'index' && (
        <View style={styles.tab}>
          <TouchableOpacity style={styles.plus} accessibilityLabel="Aggiungi" onPress={() => setAdding(true)} activeOpacity={0.85}>
            <Ionicons name="add" size={32} color="#fff" />
          </TouchableOpacity>
          <Text style={[styles.label, styles.labelOn]}>Aggiungi</Text>
        </View>
      )}
      {tab('archive')}
      <AddSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar:     { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff', paddingTop: 10, paddingHorizontal: 8,
             borderTopWidth: 1, borderTopColor: colors.line },
  tab:     { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
  pill:    { borderRadius: 16, paddingHorizontal: 18, paddingVertical: 4 },
  pillOn:  { backgroundColor: colors.primarySoft },
  label:   { fontSize: 12, fontWeight: '700', color: colors.muted },
  labelOn: { color: colors.primary },
  plus:    { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
             marginTop: -26, elevation: 6, shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
});
