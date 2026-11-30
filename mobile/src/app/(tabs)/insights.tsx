import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FactorBars, LineChart } from '@/components/charts';
import { Button, Card, H1, H2, Label, Notice, P, Pill, Screen, StatTile } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { featureLabel } from '@/ml/labels';
import { useMonitor } from '@/state/monitor';

const metrics = require('../../../assets/model/metrics.json') as Metrics;

type Rates = { sensitivity: number; specificity: number; false_alarm_rate: number };
type Metrics = {
  model_source: string;
  trained_at: string;
  params: { n_estimators: number; max_depth: number };
  n_features: number;
  dataset: { windows: number; fall_windows: number; adl_windows: number; subjects: number; test_subjects: string[] };
  test: {
    accuracy: number; precision: number; recall: number; f1: number; roc_auc: number | null;
    confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
    global_threshold: Rates & { threshold: number };
    personalized_threshold: Rates;
  };
  threshold_curve: { threshold: number; precision: number; recall: number; false_alarm_rate: number }[];
  top_features: { name: string; importance: number }[];
};

const pct = (v: number | null | undefined) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`);

export default function Insights() {
  const { calibration } = useMonitor();
  const [w, setW] = useState(300);
  const t = metrics.test;
  const cm = t.confusion_matrix;
  const synthetic = metrics.model_source !== 'SisFall';

  return (
    <Screen>
      <Animated.View entering={FadeInDown} style={{ gap: 6, marginTop: S.sm }}>
        <H1>Model insights</H1>
        <P>Random Forest · {metrics.params.n_estimators} trees · {metrics.n_features} features · subject-independent test</P>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill text={`Trained on ${metrics.model_source}`} color={synthetic ? C.warn : C.ok} icon="server" />
          <Pill text={new Date(metrics.trained_at).toLocaleDateString()} color={C.muted} icon="calendar" />
        </View>
      </Animated.View>

      {synthetic && (
        <View style={{ marginTop: S.lg }}>
          <Notice icon="flask" title="Demo model">
            This build ships a model trained on synthetic placeholder data, so these numbers are not meaningful. Retrain with the real SisFall dataset (see README) before relying on detection.
          </Notice>
        </View>
      )}

      <Animated.View entering={FadeInDown.delay(100)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.lg }}>
        <StatTile icon="checkmark-done" label="Accuracy" value={pct(t.accuracy)} />
        <StatTile icon="locate" label="Precision" value={pct(t.precision)} color={C.cyan} />
        <StatTile icon="pulse" label="Recall" value={pct(t.recall)} color={C.violet} />
        <StatTile icon="ribbon" label="F1 score" value={pct(t.f1)} color={C.pink} />
        <StatTile icon="trending-up" label="ROC AUC" value={t.roc_auc == null ? '-' : t.roc_auc.toFixed(3)} color={C.ok} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <H2>Global vs personalized threshold</H2>
          <P>Held-out subjects were calibrated on half of their own normal activity, then scored with their personal limit.</P>
          <Compare label="Sensitivity (falls caught)" a={t.global_threshold.sensitivity} b={t.personalized_threshold.sensitivity} />
          <Compare label="Specificity" a={t.global_threshold.specificity} b={t.personalized_threshold.specificity} />
          <Compare label="False alarm rate" a={t.global_threshold.false_alarm_rate} b={t.personalized_threshold.false_alarm_rate} lowerBetter />
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Legend color={C.faint} text="Global 50%" />
            <Legend color={C.teal} text="Personalized" />
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(300)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <H2>Threshold trade-off</H2>
          <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            <LineChart
              width={w}
              series={[
                { name: 'Recall', color: C.violet, values: metrics.threshold_curve.map((p) => ({ x: p.threshold, y: p.recall })) },
                { name: 'Precision', color: C.cyan, values: metrics.threshold_curve.map((p) => ({ x: p.threshold, y: p.precision })) },
                { name: 'False alarms', color: C.danger, values: metrics.threshold_curve.map((p) => ({ x: p.threshold, y: p.false_alarm_rate })) },
              ]}
              marker={{ x: calibration.threshold, label: `you ${Math.round(calibration.threshold * 100)}%` }}
              xLabel="decision threshold"
            />
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(400)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <H2>Confusion matrix</H2>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Cell label="True ADL" value={cm.tn} color={C.ok} />
            <Cell label="False alarm" value={cm.fp} color={C.warn} />
          </View>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Cell label="Missed fall" value={cm.fn} color={C.danger} />
            <Cell label="Fall caught" value={cm.tp} color={C.teal} />
          </View>
          <Label>{metrics.dataset.windows} windows · {metrics.dataset.subjects} subjects · test: {metrics.dataset.test_subjects.join(', ')}</Label>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(500)} style={{ marginTop: S.lg }}>
        <Card style={{ gap: S.md }}>
          <H2>Most important features</H2>
          <FactorBars factors={metrics.top_features.slice(0, 8).map((f) => ({ feature: f.name, label: featureLabel(f.name), contribution: f.importance, value: 0 }))} />
          <P>Feature importance from the Random Forest. Each alert also shows its own explanation (on-device tree attribution, or SHAP from the server).</P>
        </Card>
      </Animated.View>

      <View style={{ marginTop: S.lg }}>
        <Button title="Analyze an uploaded recording" icon="cloud-upload" variant="ghost" onPress={() => router.push('/upload')} />
      </View>
    </Screen>
  );
}

function Compare({ label, a, b, lowerBetter }: { label: string; a: number; b: number; lowerBetter?: boolean }) {
  const better = lowerBetter ? b <= a : b >= a;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: C.muted, fontSize: 13 }}>{label}</Text>
        <Text style={{ color: better ? C.ok : C.warn, fontWeight: '800', fontSize: 13 }}>{pct(a)} → {pct(b)}</Text>
      </View>
      <Bar v={a} color={C.faint} />
      <Bar v={b} color={C.teal} />
    </View>
  );
}

function Bar({ v, color }: { v: number; color: string }) {
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.06)' }}>
      <View style={{ height: 6, borderRadius: 3, width: `${Math.max(1, v * 100)}%`, backgroundColor: color }} />
    </View>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ color: C.muted, fontSize: 12 }}>{text}</Text>
    </View>
  );
}

function Cell({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={{ flex: 1, padding: S.md, borderRadius: 14, backgroundColor: `${color}18`, borderWidth: 1, borderColor: `${color}44` }}>
      <Text style={{ color, fontSize: 24, fontWeight: '900' }}>{value}</Text>
      <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}
