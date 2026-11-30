import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Card, H1, H2, P, Pill, Screen, Segmented } from '@/components/ui';
import { C, gradients, S } from '@/constants/theme';
import { api, apiBase, apiConfigured } from '@/services/api';
import { isFirebaseConfigured } from '@/services/firebase';
import { useAuth } from '@/state/auth';
import { useMonitor } from '@/state/monitor';

export default function Profile() {
  const { profile, user, saveProfile, signOut } = useAuth();
  const { calibration, stop } = useMonitor();
  const [backend, setBackend] = useState<'checking' | 'online' | 'offline' | 'off'>(apiConfigured ? 'checking' : 'off');
  const [smsServer, setSmsServer] = useState(false);

  useEffect(() => {
    if (!apiConfigured) return;
    api.health().then((h) => { setBackend('online'); setSmsServer(h.sms_configured); }).catch(() => setBackend('offline'));
  }, []);

  if (!profile) return null;
  const initials = profile.name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  const setSettings = (patch: Partial<typeof profile.settings>) =>
    saveProfile({ ...profile, settings: { ...profile.settings, ...patch } });

  return (
    <Screen>
      <Animated.View entering={FadeInDown} style={{ alignItems: 'center', gap: S.sm, marginTop: S.lg }}>
        <LinearGradient colors={gradients.primary} style={{ width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#06121F', fontSize: 32, fontWeight: '900' }}>{initials || '?'}</Text>
        </LinearGradient>
        <H1 style={{ fontSize: 24 }}>{profile.name}</H1>
        <P>{user?.offline ? 'Offline demo account' : user?.email}</P>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(100)} style={{ marginTop: S.xl }}>
        <Card style={{ gap: S.md }}>
          <Header title="Personal details" action="Edit" onPress={() => router.push('/edit-profile')} />
          <Info icon="calendar" label="Age" value={profile.age ? `${profile.age} years` : '-'} />
          <Info icon="body" label="Height / weight" value={`${profile.heightCm || '-'} cm · ${profile.weightKg || '-'} kg`} />
          <Info icon="call" label="Phone" value={profile.phone || '-'} />
          <Info icon="medkit" label="Medical notes" value={profile.conditions || '-'} />
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(150)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <Header title="Emergency contacts" action="Edit" onPress={() => router.push('/edit-profile')} />
          {profile.contacts.map((c, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: `${C.pink}22`, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="heart" size={18} color={C.pink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '700' }}>{c.name}{c.relation ? ` · ${c.relation}` : ''}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{[c.email, c.phone].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>
          ))}
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <Header title="Personal detection" action="Recalibrate" onPress={() => router.push('/calibrate')} />
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Pill text={calibration.calibrated ? 'Calibrated' : 'Not calibrated'} color={calibration.calibrated ? C.ok : C.warn} />
            <Pill text={`${calibration.falseAlarms} false alarms learned`} color={C.violet} />
          </View>
          <Info icon="options" label="Alarm limit" value={`${Math.round(calibration.threshold * 100)}%`} />
          <Info icon="flash" label="Impact gate" value={`${calibration.impactGateG.toFixed(2)} g`} />
          {calibration.updatedAt ? <Info icon="time" label="Updated" value={new Date(calibration.updatedAt).toLocaleString()} /> : null}
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(250)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.lg }}>
          <H2>Alert settings</H2>
          <View style={{ gap: 6 }}>
            <Text style={{ color: C.muted, fontSize: 13 }}>“Are you OK?” countdown</Text>
            <Segmented value={String(profile.settings.countdownSeconds)} onChange={(v) => setSettings({ countdownSeconds: Number(v) })}
              options={['15', '30', '45', '60'].map((v) => ({ value: v, label: `${v}s` }))} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontWeight: '700' }}>Automatic SMS</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>Send through the FallGuard server (Twilio) when available; otherwise opens your SMS app.</Text>
            </View>
            <Switch value={profile.settings.autoSms} onValueChange={(autoSms) => setSettings({ autoSms })}
              trackColor={{ true: C.teal, false: C.faint }} thumbColor="#fff" />
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(300)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <H2>Connections</H2>
          <Status label="Firebase (accounts + email)" ok={isFirebaseConfigured} text={isFirebaseConfigured ? 'Connected' : 'Not configured'} />
          <Status label={`Backend ${apiBase ?? ''}`} ok={backend === 'online'}
            text={{ checking: 'Checking…', online: 'Online', offline: 'Unreachable', off: 'Not configured' }[backend]} />
          <Status label="Server SMS (Twilio)" ok={smsServer} text={smsServer ? 'Ready' : 'Off'} />
          <Status label="Google Places (hospitals)" ok={Boolean(process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY)}
            text={process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ? 'Enabled' : 'Maps link only'} />
        </Card>
      </Animated.View>

      <View style={{ marginTop: S.xl }}>
        <Button title="Sign out" icon="log-out-outline" variant="ghost" onPress={() => { stop(); void signOut(); }} />
      </View>
    </Screen>
  );
}

function Header({ title, action, onPress }: { title: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <H2>{title}</H2>
      <Text onPress={onPress} style={{ color: C.teal, fontWeight: '800' }}>{action}</Text>
    </View>
  );
}

function Info({ icon, label, value }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <Ionicons name={icon} size={18} color={C.muted} />
      <Text style={{ color: C.muted, width: 120 }}>{label}</Text>
      <Text style={{ color: C.text, flex: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

function Status({ label, ok, text }: { label: string; ok: boolean; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ok ? C.ok : C.faint }} />
      <Text style={{ color: C.muted, flex: 1 }} numberOfLines={1}>{label}</Text>
      <Text style={{ color: ok ? C.ok : C.muted, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}
