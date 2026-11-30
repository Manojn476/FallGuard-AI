import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { Button, Card, Field, H1, IconButton, Notice, P, Screen } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { friendlyAuthError, isFirebaseConfigured, useAuth } from '@/state/auth';

export default function SignUp() {
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await signUp(email, password);
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', marginTop: S.sm }}>
          <IconButton icon="chevron-back" onPress={() => router.back()} />
        </View>
        <Animated.View entering={FadeInUp.duration(600)} style={{ marginTop: S.xl, gap: 6 }}>
          <H1>Create account</H1>
          <P>Next you&apos;ll add your details and the people we should alert if you fall.</P>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(150).duration(600)} style={{ marginTop: S.xl }}>
          <Card style={{ gap: S.lg }}>
            {!isFirebaseConfigured && <Notice title="Firebase not configured">Sign-up needs your Firebase keys in mobile/.env.</Notice>}
            <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
            <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" />
            <Field label="Confirm password" icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="Repeat password" />
            {error ? <Text style={{ color: C.danger }}>{error}</Text> : null}
            <Button title="Create account" icon="person-add-outline" onPress={submit} loading={busy} disabled={!isFirebaseConfigured} />
          </Card>
        </Animated.View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
