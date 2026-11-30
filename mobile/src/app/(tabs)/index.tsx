import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { ProbabilityGauge, Waveform } from '@/components/charts';
import { PulseShield } from '@/components/pulse-shield';
import { Blink, Button, Card, H1, H2, Label, Notice, P, Pill, Screen, StatTile, type IconName } from '@/components/ui';
import { C, R, S } from '@/constants/theme';
import { forest } from '@/ml/detector';
import { useAuth } from '@/state/auth';
import { useMonitor } from '@/state/monitor';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function MonitorScreen() {
  const { profile } = useAuth();
  const { status, live, calibration, start, stop, triggerTestAlert, sensorsAvailable } = useMonitor();
  const [width, setWidth] = useState(300);
  const active = status !== 'idle';
  const first = profile?.name.split(' ')[0] ?? '';

  const statusColor = status === 'calibrating' ? C.violet : active ? C.teal : C.muted;
  const statusText = status === 'calibrating' ? 'CALIBRATING' : active ? 'PROTECTED' : 'PAUSED';

  return (
    <Screen>
      <Animated.View entering={FadeInUp.duration(500)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: S.sm }}>
        <View style={{ flex: 1 }}>
          <P>{greeting()},</P>
          <H1 style={{ fontSize: 26 }}>{first || 'there'} 👋</H1>
        </View>
        {active ? (
          <Blink><Pill text="LIVE" color={C.danger} icon="radio-button-on" /></Blink>
        ) : (
          <Pill text="OFF" color={C.muted} icon="pause" />
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(100).duration(700)} style={{ alignItems: 'center', marginTop: S.sm }}>
        <PulseShield active={active} color={statusColor} label={statusText} icon={active ? 'shield-checkmark' : 'shield-outline'} />
        <P style={{ textAlign: 'center', marginTop: -S.md, maxWidth: 300 }}>
          {active
            ? 'Watching your movement in real time. Keep the app open with your phone in a pocket or on a belt.'
            : 'Start monitoring to analyze your accelerometer and gyroscope live.'}
        </P>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200).duration(600)} style={{ marginTop: S.xl, gap: S.md }}>
        {sensorsAvailable === false && (
          <Notice icon="warning" color={C.danger} title="Motion sensors unavailable">
            This device or browser does not expose an accelerometer. Run the app on a physical phone.
          </Notice>
        )}
        {!calibration.calibrated && (
          <Pressable onPress={() => router.push('/calibrate')}>
            <Notice icon="sparkles" color={C.violet} title="Personalize your detection (recommended)">
              Tap to run a 90-second calibration so FallGuard learns your normal movement and reduces false alarms.
            </Notice>
          </Pressable>
        )}
        {active ? (
          <Button title="Stop monitoring" icon="stop-circle" variant="ghost" onPress={stop} />
        ) : (
          <Button title="Start live monitoring" icon="play-circle" onPress={start} />
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(300).duration(600)} style={{ marginTop: S.xl }}>
        <Card style={{ gap: S.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <H2>Live analysis</H2>
            <Pill text={calibration.calibrated ? 'Personalized' : 'Default limit'} color={calibration.calibrated ? C.violet : C.warn} icon="person" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
            <ProbabilityGauge value={live.prob} threshold={calibration.threshold} size={140} />
            <View style={{ flex: 1, gap: S.md }}>
              <Metric label="Peak acceleration" value={`${live.peakG.toFixed(2)} g`} hot={live.peakG >= calibration.impactGateG} />
              <Metric label="Impact gate" value={`${calibration.impactGateG.toFixed(2)} g`} />
              <Metric label="Highest risk seen" value={`${Math.round(live.maxProb * 100)}%`} />
            </View>
          </View>
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 6 }}>
            <Label>Acceleration |a| (g) · last 4 s</Label>
            <Waveform values={live.acc} width={width} min={0} max={3} color={C.teal} refLine={calibration.impactGateG} refLabel="impact gate" />
            <Label>Rotation |ω| (°/s)</Label>
            <Waveform values={live.gyro} width={width} height={60} min={0} max={400} color={C.violet} />
          </View>
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
            <StatTile icon="speedometer" label="Sensor rate" value={`${Math.round(live.rateHz)} Hz`} />
            <StatTile icon="layers" label="Windows" value={`${live.windows}`} color={C.violet} />
            <StatTile icon="git-network" label="Trees" value={`${forest.size}`} color={C.cyan} />
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(400).duration(600)} style={{ marginTop: S.xl, gap: S.md }}>
        <H2>Quick actions</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          <Action icon="alert-circle" color={C.danger} title="Test alert" sub="Rehearse the flow" onPress={triggerTestAlert} />
          <Action icon="medkit" color={C.pink} title="Hospitals" sub="Nearest care" onPress={() => router.push('/hospitals')} />
          <Action icon="sparkles" color={C.violet} title="Calibrate" sub="Re-learn my motion" onPress={() => router.push('/calibrate')} />
          <Action icon="cloud-upload" color={C.cyan} title="Analyze file" sub="Upload recording" onPress={() => router.push('/upload')} />
        </View>
      </Animated.View>
    </Screen>
  );
}

function Metric({ label, value, hot }: { label: string; value: string; hot?: boolean }) {
  return (
    <View>
      <Text style={{ color: C.muted, fontSize: 11 }}>{label}</Text>
      <Text style={{ color: hot ? C.danger : C.text, fontSize: 18, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

function Action({ icon, color, title, sub, onPress }: { icon: IconName; color: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ width: '47%', flexGrow: 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ padding: S.lg, borderRadius: R.lg, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, gap: S.sm }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: `${color}22`, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={22} color={color} />
        </View>
        <Text style={{ color: C.text, fontWeight: '800', fontSize: 15 }}>{title}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{sub}</Text>
      </View>
    </Pressable>
  );
}
