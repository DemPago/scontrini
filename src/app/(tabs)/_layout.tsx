import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '../../components/Text';
import { TabBar } from '../../components/TabBar';
import { ProfileButton } from '../../components/ProfileButton';
import { colors } from '../../lib/theme';

function BackButton() {
  const router = useRouter();
  return (
    <TouchableOpacity style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel="Indietro" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      <Ionicons name="arrow-back" size={24} color={colors.ink} />
    </TouchableOpacity>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={props => <TabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleAlign: 'center',
        headerTitleStyle: { fontFamily: fonts.heavy, fontSize: 18, color: colors.ink },
        headerRight: () => <ProfileButton />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Trasferte' }} />
      <Tabs.Screen name="archive" options={{ title: 'Archivio' }} />
      <Tabs.Screen name="settings" options={{ title: 'Profilo', headerLeft: () => <BackButton />, headerRight: () => null }} />
    </Tabs>
  );
}
