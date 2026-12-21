import React from 'react';
import { Tabs } from 'expo-router';
import { TabBar } from '../../components/TabBar';
import { AppHeader } from '../../components/AppHeader';

export default function TabsLayout() {
  return (
    <Tabs tabBar={props => <TabBar {...props} />} screenOptions={{ header: props => <AppHeader {...props} /> }}>
      <Tabs.Screen name="index" options={{ title: 'Trasferte' }} />
      <Tabs.Screen name="archive" options={{ title: 'Archivio' }} />
      <Tabs.Screen name="settings" options={{ title: 'Profilo' }} />
    </Tabs>
  );
}
