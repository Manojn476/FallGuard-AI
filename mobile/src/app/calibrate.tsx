import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedProps, useSharedValue, withTiming, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Stop } from 'react-native-svg';

import { Button, Card, H1, H2, IconButton, P, Screen, Segmented } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { MIN_CAL_WINDOWS } from '@/ml/threshold';
import { useMonitor } from '@/state/monitor';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const TIPS = [
  { icon: 'walk', text: 'Walk around normally' },
  { icon: 'arrow-down-circle', text: 'Sit down and stand up a few times' },
  { icon: 'body', text: 'Bend, reach, turn - your usual moves' },
] as const;

export default function Calibrate() {
  const { status, calProgress, calibration, startCalibration, cancelCalibration, live, sensorsAvailable } = useMonitor();
  const [seconds, setSeconds] = useState<'60' | '90' | '120'>('90');
  const [before] = useState(calibration);
  const [started, setStarted] = useState(false);
  const running = status === 'calibrating';
  const finished = started && !running && calProgress >= 1;

  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(calProgress, { duration: 450, easing: Easing.out(Easing.quad) });
  }, [calProgress, p]);
  const R0 = 100;
  const circ = 2 * Math.PI * R0;
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));

  const begin = async () => {
    setStarted(true);
    await startCalibration(Number(seconds));
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: S.sm }}>
        <IconButton icon="close" onPress={() => { if (running) cancelCalibration(); router.back(); }} />
      </View>
      <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 6, marginTop: S.lg }}>
        <H1>Personal calibration</H1>
        <P>FallGuard scores your everyday movement and sets your personal alarm limit just above it - fewer false alarms, falls still caught.</P>
      </Animated.View>

      <View style={{ alignItems: 'center', marginVertical: S.xl }}>
        <View style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={230} height={230} style={{ position: 'absolute' }}>
<G transform="rotate(-90 115 115)">
            <Defs>
              <LinearGradient id="cg" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={C.teal} />
                <Stop offset="1" stopColor={C.violet} />
              </LinearGradient>
            </Defs>
            <Circle cx={115} cy={115} r={R0} stroke="rgba(255,255,255,0.08)" strokeWidth={14} fill="none" />
            <AnimatedCircle cx={115} cy={115} r={R0} stroke="url(#cg)" strokeWidth={14} fill="none" strokeLinecap="round"
              strokeDasharray={`${circ} ${circ}`} animatedProps={props} />
          </G>
</Svg>
          {finished ? (
            <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={64} color={C.ok} />
              <Text style={{ color: C.text, fontWeight: '800', marginTop: 4 }}>Calibrated</Text>
            </Animated.View>
          ) : (
            <>
              <Text style={{ color: C.text, fontSize: 44, fontWeight: '900' }}>{Math.round(calProgress * 100)}%</Text>
              <Text style={{ color: C.muted }}>{running ? `${live.windows} windows · ${Math.round(live.rateHz)} Hz` : 'Ready'}</Text>
            </>
          )}
        </View>
      </View>

      {finished ? (
        <Animated.View entering={FadeInDown} style={{ gap: S.lg }}>
          <Card style={{ gap: S.md }}>
            <H2>Your personal profile</H2>
            {calibration.calibrated ? (
              <>
                <Row label="Alarm limit" before={`${Math.round(before.threshold * 100)}%`} after={`${Math.round(calibration.threshold * 100)}%`} />
                <Row label="Impact gate" before={`${before.impactGateG.toFixed(2)} g`} after={`${calibration.impactGateG.toFixed(2)} g`} />
                <Row label="Your normal risk (avg)" after={`${Math.round((calibration.normalProbMean ?? 0) * 100)}%`} />
                <Row label="Windows analyzed" after={`${calibration.windows}`} />
              </>
            ) : (
              <P>Not enough movement data ({calibration.windows} windows, need {MIN_CAL_WINDOWS}). Default limits kept - try again for longer.</P>
            )}
          </Card>
          <Button title="Done - keep monitoring" icon="shield-checkmark" onPress={() => router.back()} />
        </Animated.View>
      ) : running ? (
        <View style={{ gap: S.md }}>
          {TIPS.map((t, i) => (
            <Animated.View key={t.text} entering={FadeInDown.delay(i * 150)} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
              <Ionicons name={t.icon} size={22} color={C.teal} />
              <Text style={{ color: C.text }}>{t.text}</Text>
            </Animated.View>
          ))}
          <Button title="Cancel" variant="ghost" onPress={cancelCalibration} style={{ marginTop: S.md }} />
        </View>
      ) : (
        <View style={{ gap: S.lg }}>
          <Segmented value={seconds} onChange={setSeconds}
            options={[{ value: '60', label: '1 min' }, { value: '90', label: '1.5 min' }, { value: '120', label: '2 min' }]} />
          <P>Keep the phone where you normally carry it (pocket or belt) and move as you usually do.</P>
          {sensorsAvailable === false && <Text style={{ color: C.danger }}>Motion sensors are not available on this device.</Text>}
          <Button title="Start calibration" icon="play" onPress={begin} />
        </View>
      )}
    </Screen>
  );
}

function Row({ label, before, after }: { label: string; before?: string; after: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ color: C.muted }}>{label}</Text>
      <Text style={{ color: C.text, fontWeight: '800' }}>
        {before ? <Text style={{ color: C.faint, fontWeight: '400' }}>{before} → </Text> : null}
        {after}
      </Text>
    </View>
  );
}
