import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#8E8E93',
        tabBarStyle: { backgroundColor: '#fff', borderTopColor: '#E5E5EA' },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
        headerStyle: { backgroundColor: '#fff' },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700', fontSize: 17, color: '#000' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trasferte',
          tabBarIcon: ({ color, size }) => <Ionicons name="airplane-outline" size={size} color={String(color ?? '#8E8E93')} />,
        }}
      />
      <Tabs.Screen
        name="archive"
        options={{
          title: 'Archivio',
          tabBarIcon: ({ color, size }) => <Ionicons name="archive-outline" size={size} color={String(color ?? '#8E8E93')} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Profilo',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" size={size} color={String(color ?? '#8E8E93')} />,
        }}
      />
    </Tabs>
  );
}
