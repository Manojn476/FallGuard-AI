import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { FactorBars, LineChart } from '@/components/charts';
import { Button, Card, H1, H2, IconButton, Notice, P, Pill, Screen, StatTile } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { featureLabel } from '@/ml/labels';
import { api, apiConfigured, type UploadResult } from '@/services/api';
import { useAuth } from '@/state/auth';

export default function Upload() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [result, setResult] = useState<UploadResult | null>(null);
  const [w, setW] = useState(300);

  const pick = async () => {
    setError('');
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/plain', 'text/csv', 'text/comma-separated-values', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    const f = res.assets[0];
    setName(f.name);
    setBusy(true);
    setResult(null);
    try {
      setResult(await api.upload({ uri: f.uri, name: f.name, mimeType: f.mimeType }, user?.uid));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const dur = result?.duration_s || 1;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.sm }}>
        <IconButton icon="chevron-back" onPress={() => router.back()} />
        <H1 style={{ fontSize: 24 }}>Analyze recording</H1>
      </View>
      <P style={{ marginTop: S.md }}>
        Upload a SisFall .txt file or a CSV with columns ax, ay, az (g), gx, gy, gz (°/s) at 50 Hz. The server scores every 3-second window with your personal threshold.
      </P>
      <View style={{ marginTop: S.lg, gap: S.md }}>
        {!apiConfigured && <Notice title="Backend not configured">Set EXPO_PUBLIC_API_URL in mobile/.env and start the FastAPI server.</Notice>}
        <Button title={busy ? 'Analyzing…' : 'Choose file'} icon="document-attach" onPress={pick} loading={busy} disabled={!apiConfigured} />
        {error ? <Text style={{ color: C.danger }}>{error}</Text> : null}
      </View>

      {result && (
        <Animated.View entering={FadeInDown} style={{ marginTop: S.xl, gap: S.lg }}>
          <Animated.View entering={ZoomIn.springify()}>
            <Card glow={result.fall_detected ? C.danger : C.ok} style={{ alignItems: 'center', gap: S.sm }}>
              <Pill text={result.fall_detected ? 'FALL DETECTED' : 'NO FALL'} color={result.fall_detected ? C.danger : C.ok} icon={result.fall_detected ? 'warning' : 'checkmark-circle'} />
              <Text style={{ color: C.text, fontSize: 40, fontWeight: '900' }}>{Math.round(result.max_prob * 100)}%</Text>
              <P>peak risk at {result.max_prob_at_s.toFixed(1)} s · {name}</P>
            </Card>
          </Animated.View>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <StatTile icon="time" label="Duration" value={`${result.duration_s.toFixed(1)} s`} />
            <StatTile icon="layers" label="Windows" value={`${result.windows}`} color={C.violet} />
            <StatTile icon="options" label="Your limit" value={`${Math.round(result.threshold * 100)}%`} color={C.pink} />
          </View>
          <Card style={{ gap: S.md }}>
            <H2>Risk over time</H2>
            <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
              <LineChart width={w}
                series={[
                  { name: 'Fall probability', color: C.danger, values: result.timeline.map((t) => ({ x: t.t / dur, y: t.prob })) },
                  { name: 'Peak |a| / 4 g', color: C.teal, values: result.timeline.map((t) => ({ x: t.t / dur, y: Math.min(1, t.peak_g / 4) })) },
                ]}
                xLabel={`time (0 - ${dur.toFixed(0)} s)`} />
            </View>
          </Card>
          <Card style={{ gap: S.md }}>
            <H2>SHAP explanation (highest-risk window)</H2>
            <FactorBars factors={result.explanation.slice(0, 8).map((x) => ({ feature: x.feature, label: featureLabel(x.feature), contribution: x.contribution, value: x.value }))} />
          </Card>
        </Animated.View>
      )}
    </Screen>
  );
}
