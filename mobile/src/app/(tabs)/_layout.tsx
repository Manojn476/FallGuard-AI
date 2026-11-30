import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { C } from '@/constants/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName, active: IconName) =>
  function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
    return (
      <View style={{ alignItems: 'center' }}>
        <Ionicons name={focused ? active : name} size={23} color={String(color)} />
        {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: C.teal, marginTop: 3 }} />}
      </View>
    );
  };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.teal,
        tabBarInactiveTintColor: C.faint,
        tabBarShowLabel: true,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarStyle: {
          position: 'absolute',
          left: 16, right: 16, bottom: Platform.OS === 'ios' ? 24 : 14,
          height: 68, paddingTop: 8, paddingBottom: 8,
          borderRadius: 24, borderTopWidth: 0, borderWidth: 1, borderColor: C.border,
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : 'rgba(11,20,48,0.96)',
          overflow: 'hidden', elevation: 0,
        },
        tabBarBackground: () =>
          Platform.OS === 'ios' ? <BlurView tint="dark" intensity={60} style={StyleSheet.absoluteFill} /> : null,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Monitor', tabBarIcon: icon('pulse-outline', 'pulse') }} />
      <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: icon('time-outline', 'time') }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights', tabBarIcon: icon('analytics-outline', 'analytics') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
