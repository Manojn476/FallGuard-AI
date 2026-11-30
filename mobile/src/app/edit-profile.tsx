import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ContactsEditor, PersonalFields, validateContacts } from '@/components/profile-form';
import { Button, Card, H1, H2, IconButton, Screen } from '@/components/ui';
import { C, S } from '@/constants/theme';
import type { UserProfile } from '@/services/types';
import { useAuth } from '@/state/auth';

export default function EditProfile() {
  const { profile, saveProfile } = useAuth();
  const [p, setP] = useState<UserProfile | null>(profile);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!p) return null;

  const save = async () => {
    setError('');
    if (!p.name.trim()) return setError('Name is required.');
    const err = validateContacts(p.contacts);
    if (err) return setError(err);
    setBusy(true);
    try {
      await saveProfile(p);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.sm }}>
          <IconButton icon="chevron-back" onPress={() => router.back()} />
          <H1 style={{ fontSize: 24 }}>Edit profile</H1>
        </View>
        <Animated.View entering={FadeInDown} style={{ marginTop: S.xl, gap: S.lg }}>
          <Card style={{ gap: S.lg }}>
            <H2>About you</H2>
            <PersonalFields p={p} set={(patch) => setP({ ...p, ...patch })} />
          </Card>
          <Card style={{ gap: S.lg }}>
            <H2>Emergency contacts</H2>
            <ContactsEditor contacts={p.contacts} onChange={(contacts) => setP({ ...p, contacts })} />
          </Card>
          {error ? <Text style={{ color: C.danger }}>{error}</Text> : null}
          <Button title="Save changes" icon="save" onPress={save} loading={busy} />
        </Animated.View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
