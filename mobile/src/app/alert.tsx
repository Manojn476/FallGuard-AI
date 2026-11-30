import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, Text, Vibration, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeInDown, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';

import { FactorBars } from '@/components/charts';
import { Backdrop, Button, Card, H2, Label, Pill } from '@/components/ui';
import { C, gradients, S } from '@/constants/theme';
import { featureLabel } from '@/ml/labels';
import { buildMessage, getLocation, hospitalsLink, mapsLink, sendEmail, sendSms, type Coords } from '@/services/alerts';
import { api, apiConfigured } from '@/services/api';
import { saveEvent } from '@/services/store';
import type { Factor, FallEvent } from '@/services/types';
import { useAuth } from '@/state/auth';
import { type PendingAlert, useMonitor } from '@/state/monitor';

type StepState = 'pending' | 'running' | 'done' | 'error';
type Step = { key: string; title: string; state: StepState; detail?: string };
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function AlertScreen() {
  const { pendingAlert, resolveAlert } = useMonitor();
  const { profile, user } = useAuth();
  const [alert] = useState<PendingAlert | null>(pendingAlert);
  const total = profile?.settings.countdownSeconds ?? 30;
  const [remaining, setRemaining] = useState(total);
  const [phase, setPhase] = useState<'countdown' | 'sending' | 'sent'>('countdown');
  const [steps, setSteps] = useState<Step[]>([]);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [factors, setFactors] = useState<Factor[]>(alert?.factors ?? []);
  const [shapSource, setShapSource] = useState<'device' | 'server'>('device');
  const dispatched = useRef(false);

  // pulsing background + countdown ring
  const pulse = useSharedValue(0);
  const ring = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 500 }), withTiming(0, { duration: 500 })), -1);
    ring.value = withTiming(0, { duration: total * 1000, easing: Easing.linear });
  }, [pulse, ring, total]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: 0.25 + pulse.value * 0.35, transform: [{ scale: 1 + pulse.value * 0.08 }] }));
  const R0 = 92;
  const circ = 2 * Math.PI * R0;
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - ring.value) }));

  const updateStep = (key: string, patch: Partial<Step>) =>
    setSteps((cur) => cur.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  const dispatch = useCallback(async () => {
    if (dispatched.current || !alert || !profile || !user) return;
    dispatched.current = true;
    Vibration.cancel();
    setPhase('sending');
    setSteps([
      { key: 'loc', title: 'Getting your location', state: 'running' },
      { key: 'email', title: 'Emailing emergency contacts', state: 'pending' },
      { key: 'sms', title: 'Texting emergency contacts', state: 'pending' },
      { key: 'log', title: 'Saving to your history', state: 'pending' },
    ]);
    const c = await getLocation();
    setCoords(c);
    updateStep('loc', { state: c ? 'done' : 'error', detail: c ? `±${Math.round(c.accuracy ?? 0)} m` : 'Location unavailable' });

    const msg = buildMessage(profile, c, alert.prob, alert.test);
    updateStep('email', { state: 'running' });
    let emailResult = '';
    try {
      emailResult = await sendEmail(user.uid, profile.contacts.map((x) => x.email.trim()).filter(Boolean), msg);
      updateStep('email', { state: emailResult.startsWith('Email queued') ? 'done' : 'error', detail: emailResult });
    } catch (e) {
      emailResult = `Email failed: ${e instanceof Error ? e.message : e}`;
      updateStep('email', { state: 'error', detail: emailResult });
    }

    updateStep('sms', { state: 'running' });
    let smsResult = '';
    try {
      smsResult = await sendSms(profile.contacts.map((x) => x.phone.trim()).filter(Boolean), msg.sms, profile.settings.autoSms);
      updateStep('sms', { state: smsResult.startsWith('SMS sent') || smsResult.includes('composer') ? 'done' : 'error', detail: smsResult });
    } catch (e) {
      smsResult = `SMS failed: ${e instanceof Error ? e.message : e}`;
      updateStep('sms', { state: 'error', detail: smsResult });
    }

    updateStep('log', { state: 'running' });
    const ev: FallEvent = {
      id: alert.id, ts: alert.ts, prob: alert.prob, threshold: alert.threshold, peakG: alert.peakG,
      status: 'help_sent', test: alert.test, lat: c?.lat ?? null, lng: c?.lng ?? null, factors,
      delivery: { email: emailResult, sms: smsResult },
    };
    try {
      await saveEvent(user.uid, ev);
      updateStep('log', { state: 'done' });
    } catch (e) {
      updateStep('log', { state: 'error', detail: e instanceof Error ? e.message : String(e) });
    }
    if (apiConfigured) {
      api.logEvent({ id: ev.id, user_id: user.uid, ts: ev.ts / 1000, prob: ev.prob, threshold: ev.threshold, peak_g: ev.peakG,
        status: ev.status, lat: ev.lat, lng: ev.lng, explanation: factors, source: alert.test ? 'mobile-test' : 'mobile' }).catch(() => {});
    }
    setPhase('sent');
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [alert, profile, user, factors]);

  // countdown + vibration
  useEffect(() => {
    if (!alert) {
      router.back();
      return;
    }
    if (Platform.OS !== 'web') Vibration.vibrate([0, 700, 500], true);
    const started = Date.now();
    const timer = setInterval(() => {
      const left = Math.max(0, total - Math.floor((Date.now() - started) / 1000));
      setRemaining(left);
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      if (left <= 0) {
        clearInterval(timer);
        void dispatch();
      }
    }, 1000);
    return () => {
      clearInterval(timer);
      Vibration.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // upgrade on-device explanation to true SHAP from the backend when reachable
  useEffect(() => {
    if (!alert || !apiConfigured || alert.test) return;
    api.explain(alert.features)
      .then((r) => {
        setFactors(r.explanation.slice(0, 6).map((x) => ({ feature: x.feature, label: featureLabel(x.feature), contribution: x.contribution, value: x.value })));
        setShapSource('server');
      })
      .catch(() => {});
  }, [alert]);

  const imOk = async () => {
    if (!alert || !user) return;
    Vibration.cancel();
    dispatched.current = true;
    saveEvent(user.uid, {
      id: alert.id, ts: alert.ts, prob: alert.prob, threshold: alert.threshold, peakG: alert.peakG,
      status: 'false_alarm', test: alert.test, factors,
    }).catch(() => {});
    if (apiConfigured && !alert.test) {
      api.feedback({ user_id: user.uid, event_id: alert.id, prob: alert.prob, verdict: 'false_alarm' }).catch(() => {});
    }
    await resolveAlert('false_alarm');
    router.back();
  };

  const done = async () => {
    await resolveAlert('help');
    router.back();
  };

  if (!alert) return null;
  const firstContact = profile?.contacts.find((c) => c.phone);

  return (
    <View style={{ flex: 1, backgroundColor: '#1a0008' }}>
      <Backdrop colors={phase === 'sent' ? gradients.screen : gradients.alertBg} orbs={phase === 'sent'} />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 60, gap: S.lg }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            {alert.test ? <Pill text="TEST ALERT" color={C.warn} icon="flask" /> : <Pill text="POSSIBLE FALL DETECTED" color={C.danger} icon="warning" />}
          </View>

          {phase === 'countdown' && (
            <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', gap: S.lg }}>
              <Text style={{ color: C.text, fontSize: 32, fontWeight: '900', textAlign: 'center' }}>Are you OK?</Text>
              <Text style={{ color: '#FFC2CF', textAlign: 'center', fontSize: 15 }}>
                We’ll alert your emergency contacts with your location when the timer ends.
              </Text>
              <View style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}>
                <Animated.View style={[{ position: 'absolute', width: 230, height: 230, borderRadius: 115, backgroundColor: C.danger }, pulseStyle]} />
                <Svg width={210} height={210} style={{ position: 'absolute' }}>
<G transform="rotate(-90 105 105)">
                  <Circle cx={105} cy={105} r={R0} stroke="rgba(255,255,255,0.15)" strokeWidth={10} fill="none" />
                  <AnimatedCircle cx={105} cy={105} r={R0} stroke="#fff" strokeWidth={10} fill="none" strokeLinecap="round"
                    strokeDasharray={`${circ} ${circ}`} animatedProps={ringProps} />
                </G>
</Svg>
                <Text style={{ color: '#fff', fontSize: 72, fontWeight: '900' }}>{remaining}</Text>
                <Text style={{ color: '#FFD6DF', marginTop: -8 }}>seconds</Text>
              </View>
              <Button title="I'm OK - cancel alert" icon="happy" variant="success" onPress={imOk} style={{ alignSelf: 'stretch' }} />
              <Button title="Send help now" icon="megaphone" variant="danger" onPress={dispatch} style={{ alignSelf: 'stretch' }} />
              <Text style={{ color: '#FFC2CF', fontSize: 12, textAlign: 'center' }}>
                Fall confidence {Math.round(alert.prob * 100)}% · impact {alert.peakG.toFixed(2)} g · your limit {Math.round(alert.threshold * 100)}%
              </Text>
            </Animated.View>
          )}

          {phase !== 'countdown' && (
            <Animated.View entering={FadeInDown.duration(500)} style={{ gap: S.lg }}>
              <Text style={{ color: C.text, fontSize: 28, fontWeight: '900', textAlign: 'center' }}>
                {phase === 'sending' ? 'Contacting help…' : 'Help is on the way'}
              </Text>
              <Card style={{ gap: S.md }}>
                {steps.map((s, i) => (
                  <Animated.View key={s.key} entering={FadeInDown.delay(i * 120)} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
                    <StepIcon state={s.state} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: C.text, fontWeight: '700' }}>{s.title}</Text>
                      {s.detail ? <Text style={{ color: C.muted, fontSize: 12 }}>{s.detail}</Text> : null}
                    </View>
                  </Animated.View>
                ))}
              </Card>
              {phase === 'sent' && (
                <Animated.View entering={FadeInDown.delay(200)} style={{ gap: S.md }}>
                  {firstContact && (
                    <Button title={`Call ${firstContact.name}`} icon="call" onPress={() => Linking.openURL(`tel:${firstContact.phone}`)} />
                  )}
                  <View style={{ flexDirection: 'row', gap: S.md }}>
                    <Button title="Hospitals" icon="medkit" variant="ghost" style={{ flex: 1 }} onPress={() => router.push('/hospitals')} />
                    {coords && <Button title="My location" icon="map" variant="ghost" style={{ flex: 1 }} onPress={() => Linking.openURL(mapsLink(coords))} />}
                  </View>
                  {!coords && <Button title="Find hospitals in Maps" icon="map" variant="ghost" onPress={() => Linking.openURL(hospitalsLink(null))} />}
                  <Button title="Done" icon="checkmark" variant="success" onPress={done} />
                </Animated.View>
              )}
            </Animated.View>
          )}

          {factors.length > 0 && (
            <Card style={{ gap: S.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <H2>Why this was flagged</H2>
                <Label>{shapSource === 'server' ? 'SHAP' : 'On-device'}</Label>
              </View>
              <FactorBars factors={factors} />
            </Card>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function StepIcon({ state }: { state: StepState }) {
  const spin = useSharedValue(0);
  useEffect(() => {
    if (state === 'running') spin.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1);
  }, [state, spin]);
  const s = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const map = {
    pending: { icon: 'ellipse-outline', color: C.faint },
    running: { icon: 'sync', color: C.cyan },
    done: { icon: 'checkmark-circle', color: C.ok },
    error: { icon: 'alert-circle', color: C.warn },
  } as const;
  const m = map[state];
  return (
    <Animated.View style={state === 'running' ? s : undefined}>
      <Ionicons name={m.icon} size={24} color={m.color} />
    </Animated.View>
  );
}
