import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { PulseShield } from '@/components/pulse-shield';
import { Button, Card, Field, H1, Notice, P, Screen } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { friendlyAuthError, isFirebaseConfigured, useAuth } from '@/state/auth';

export default function SignIn() {
  const { signIn, resetPassword, startOfflineDemo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const submit = async () => {
    setError('');
    setInfo('');
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError('');
    if (!email) return setError('Enter your email first, then tap "Forgot password".');
    try {
      await resetPassword(email);
      setInfo('Password reset email sent.');
    } catch (e) {
      setError(friendlyAuthError(e));
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View entering={FadeInUp.duration(700)} style={{ alignItems: 'center', marginTop: S.lg }}>
          <PulseShield active size={96} />
          <H1 style={{ marginTop: -S.md }}>FallGuard AI</H1>
          <P style={{ textAlign: 'center', marginTop: 6 }}>Personalized fall detection that learns how you move.</P>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(600)} style={{ marginTop: S.xl }}>
          <Card style={{ gap: S.lg }}>
            {!isFirebaseConfigured && (
              <Notice title="Firebase not configured">
                Add your Firebase keys to mobile/.env to enable accounts and email alerts, or try the offline demo.
              </Notice>
            )}
            <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail}
              autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
            <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword}
              secureTextEntry autoComplete="password" placeholder="••••••••" />
            {error ? <Text style={{ color: C.danger }}>{error}</Text> : null}
            {info ? <Text style={{ color: C.ok }}>{info}</Text> : null}
            <Button title="Sign in" icon="log-in-outline" onPress={submit} loading={busy} />
            <Pressable onPress={forgot}><Text style={{ color: C.muted, textAlign: 'center' }}>Forgot password?</Text></Pressable>
          </Card>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(400).duration(600)} style={{ gap: S.md, marginTop: S.xl }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
            <P>New here?</P>
            <Link href="/sign-up"><Text style={{ color: C.teal, fontWeight: '700' }}>Create an account</Text></Link>
          </View>
          {!isFirebaseConfigured && (
            <Button title="Continue in offline demo" icon="flask-outline" variant="ghost" onPress={startOfflineDemo} />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
