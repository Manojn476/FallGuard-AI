import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ContactsEditor, PersonalFields, validateContacts } from '@/components/profile-form';
import { Button, Card, H1, P, Screen } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { ensureLocationPermission } from '@/services/alerts';
import { emptyProfile } from '@/services/store';
import type { UserProfile } from '@/services/types';
import { useAuth } from '@/state/auth';

const STEPS = ['About you', 'Emergency contacts', 'Permissions'];

export default function Onboarding() {
  const { profile, saveProfile, user, signOut } = useAuth();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<UserProfile>(() => profile ?? emptyProfile());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locGranted, setLocGranted] = useState<boolean | null>(null);
  const progress = useSharedValue(1 / 3);

  useEffect(() => {
    progress.value = withSpring((step + 1) / STEPS.length);
  }, [step, progress]);
  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const set = (patch: Partial<UserProfile>) => setP((cur) => ({ ...cur, ...patch }));

  const next = async () => {
    setError('');
    if (step === 0) {
      if (!p.name.trim()) return setError('Please enter your name.');
      return setStep(1);
    }
    if (step === 1) {
      const err = validateContacts(p.contacts);
      if (err) return setError(err);
      return setStep(2);
    }
    setBusy(true);
    try {
      await saveProfile({ ...p, name: p.name.trim() }); // root layout routes to the app once saved
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save profile');
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ marginTop: S.md, gap: S.md }}>
          <Text style={{ color: C.muted }}>Step {step + 1} of {STEPS.length}{user?.email ? ` · ${user.email}` : ''}</Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.card, overflow: 'hidden' }}>
            <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: C.teal }, bar]} />
          </View>
          <H1>{STEPS[step]}</H1>
          <P>
            {step === 0 && 'This helps personalize detection and gives responders useful context.'}
            {step === 1 && 'If you fall and don’t respond, we email and text these people your live location.'}
            {step === 2 && 'FallGuard needs motion sensors to detect falls and your location to tell your contacts where you are.'}
          </P>
        </View>

        <Animated.View key={step} entering={FadeInRight.duration(350)} exiting={FadeOutLeft.duration(200)} style={{ marginTop: S.xl }}>
          <Card style={{ gap: S.lg }}>
            {step === 0 && <PersonalFields p={p} set={set} />}
            {step === 1 && <ContactsEditor contacts={p.contacts} onChange={(contacts) => set({ contacts })} />}
            {step === 2 && (
              <View style={{ gap: S.lg }}>
                <PermRow icon="pulse" title="Motion sensors" text="Accelerometer + gyroscope, sampled at 50 Hz while monitoring is on." ok />
                <PermRow icon="location" title="Location" text="Only read when an alert is sent." ok={locGranted === true}
                  action={locGranted ? undefined : async () => setLocGranted(await ensureLocationPermission())} />
                {locGranted === false && <Text style={{ color: C.warn }}>Location denied - alerts will be sent without a map link. You can enable it later in system settings.</Text>}
                <PermRow icon="mail" title="Email + SMS" text="Alerts go to your contacts via Firebase email and SMS." ok />
              </View>
            )}
          </Card>
        </Animated.View>

        {error ? <Text style={{ color: C.danger, marginTop: S.md }}>{error}</Text> : null}
        <View style={{ flexDirection: 'row', gap: S.md, marginTop: S.xl }}>
          {step > 0 ? (
            <Button title="Back" variant="ghost" style={{ flex: 1 }} onPress={() => setStep(step - 1)} />
          ) : (
            <Button title="Sign out" variant="ghost" style={{ flex: 1 }} onPress={signOut} />
          )}
          <Button title={step === 2 ? 'Finish' : 'Continue'} icon={step === 2 ? 'checkmark-circle' : 'arrow-forward'} style={{ flex: 2 }} onPress={next} loading={busy} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function PermRow({ icon, title, text, ok, action }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string; ok?: boolean; action?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
      <View style={{ width: 44, height: 44, borderRadius: R.sm + 4, backgroundColor: `${C.teal}22`, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={C.teal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{title}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{text}</Text>
      </View>
      {action ? (
        <Text onPress={action} style={{ color: C.teal, fontWeight: '800' }}>Allow</Text>
      ) : ok ? <Ionicons name="checkmark-circle" size={22} color={C.ok} /> : null}
    </View>
  );
}
