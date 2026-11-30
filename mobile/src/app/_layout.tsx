import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Backdrop } from '@/components/ui';
import { C } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/state/auth';
import { MonitorProvider } from '@/state/monitor';

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg0, card: C.bg1, text: C.text, primary: C.teal, border: C.border },
};

function RootNavigator() {
  const { ready, user, onboarded } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg0 }}>
        <Backdrop />
        <ActivityIndicator color={C.teal} size="large" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg0 }, animation: 'fade_from_bottom' }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
      <Stack.Protected guard={!!user && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={!!user && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="calibrate" options={{ presentation: 'modal' }} />
        <Stack.Screen name="alert" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="hospitals" />
        <Stack.Screen name="upload" />
        <Stack.Screen name="edit-profile" />
      </Stack.Protected>
    </Stack>
  );
}

/** Fresh monitor state (and released sensors) for every signed-in user. */
function MonitorScope({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <MonitorProvider key={user?.uid ?? 'signed-out'}>{children}</MonitorProvider>;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg0 }}>
      <ThemeProvider value={theme}>
        <AuthProvider>
          <MonitorScope>
            <StatusBar style="light" />
            <RootNavigator />
          </MonitorScope>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
