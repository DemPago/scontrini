import { Tabs } from 'expo-router';
import { fonts } from '../../components/Text';
import { Ionicons } from '@expo/vector-icons';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#0F5C63',
        tabBarInactiveTintColor: '#526368',
        tabBarStyle: { backgroundColor: '#fff', borderTopColor: '#E6ECEB' },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
        headerStyle: { backgroundColor: '#fff' },
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: fonts.heavy },
        tabBarLabelStyle: { fontFamily: fonts.bold },
        headerTitleStyle: { fontWeight: '700', fontSize: 17, color: '#000' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trasferte',
          tabBarIcon: ({ color, size }) => <Ionicons name="airplane-outline" size={size} color={String(color ?? '#526368')} />,
        }}
      />
      <Tabs.Screen
        name="archive"
        options={{
          title: 'Archivio',
          tabBarIcon: ({ color, size }) => <Ionicons name="archive-outline" size={size} color={String(color ?? '#526368')} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Profilo',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" size={size} color={String(color ?? '#526368')} />,
        }}
      />
    </Tabs>
  );
}
