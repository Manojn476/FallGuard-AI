import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { C } from '@/constants/theme';
import type { Factor } from '@/services/types';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Ring gauge: fall probability vs the personal threshold marker. */
export function ProbabilityGauge({ value, threshold, size = 150, label = 'Fall risk' }: { value: number; threshold: number; size?: number; label?: string }) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const arc = 0.75; // 270 degree gauge
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(Math.min(1, Math.max(0, value)), { duration: 450, easing: Easing.out(Easing.cubic) });
  }, [value, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - arc * p.value) }));
  const over = value >= threshold;
  const color = over ? C.danger : value > threshold * 0.6 ? C.warn : C.teal;
  const thrAngle = (135 + 270 * threshold) * (Math.PI / 180);
  const cx = size / 2;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Defs>
          <SvgGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color} />
            <Stop offset="1" stopColor={C.violet} />
          </SvgGradient>
        </Defs>
        <G transform={`rotate(135 ${cx} ${cx})`}>
          <Circle cx={cx} cy={cx} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none"
            strokeDasharray={`${circ * arc} ${circ}`} strokeLinecap="round" />
          <AnimatedCircle cx={cx} cy={cx} r={r} stroke="url(#g)" strokeWidth={stroke} fill="none"
            strokeDasharray={`${circ} ${circ}`} animatedProps={props} strokeLinecap="round" />
        </G>
        <Line
          x1={cx + (r - stroke) * Math.cos(thrAngle)} y1={cx + (r - stroke) * Math.sin(thrAngle)}
          x2={cx + (r + stroke) * Math.cos(thrAngle)} y2={cx + (r + stroke) * Math.sin(thrAngle)}
          stroke={C.text} strokeWidth={3} strokeLinecap="round"
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: size * 0.2, fontWeight: '800' }}>{Math.round(value * 100)}%</Text>
        <Text style={{ color: C.muted, fontSize: 11 }}>{label}</Text>
        <Text style={{ color: C.faint, fontSize: 10, marginTop: 2 }}>limit {Math.round(threshold * 100)}%</Text>
      </View>
    </View>
  );
}

function pathFor(values: number[], w: number, h: number, min: number, max: number) {
  if (values.length < 2) return '';
  const span = max - min || 1;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((Math.min(max, Math.max(min, v)) - min) / span) * h;
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/** Live sensor waveform with optional horizontal reference line. */
export function Waveform({ values, width, height = 90, min, max, color = C.teal, refLine, refLabel }: {
  values: number[]; width: number; height?: number; min: number; max: number; color?: string; refLine?: number; refLabel?: string;
}) {
  const d = pathFor(values, width, height, min, max);
  const refY = refLine !== undefined ? height - ((refLine - min) / (max - min)) * height : null;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <SvgGradient id={`fill-${color}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </SvgGradient>
      </Defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <Line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke="rgba(255,255,255,0.05)" />
      ))}
      {refY !== null && refY >= 0 && refY <= height && (
        <>
          <Line x1={0} x2={width} y1={refY} y2={refY} stroke={C.danger} strokeDasharray="4 4" strokeOpacity={0.7} />
          {refLabel && <SvgText x={width - 4} y={refY - 4} fill={C.danger} fontSize={10} textAnchor="end">{refLabel}</SvgText>}
        </>
      )}
      {d ? (
        <>
          <Path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#fill-${color})`} />
          <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
        </>
      ) : null}
    </Svg>
  );
}

/** Simple multi-line chart (x in [0,1]). */
export function LineChart({ series, width, height = 160, marker, xLabel }: {
  series: { values: { x: number; y: number }[]; color: string; name: string }[];
  width: number; height?: number; marker?: { x: number; label: string }; xLabel?: string;
}) {
  const pad = 24;
  const w = width - pad;
  const h = height - pad;
  const toX = (x: number) => pad + x * w;
  const toY = (y: number) => h - y * h + 4;
  return (
    <View>
      <Svg width={width} height={height}>
        {[0, 0.5, 1].map((f) => (
          <G key={f}>
            <Line x1={pad} x2={width} y1={toY(f)} y2={toY(f)} stroke="rgba(255,255,255,0.06)" />
            <SvgText x={pad - 4} y={toY(f) + 3} fill={C.faint} fontSize={9} textAnchor="end">{Math.round(f * 100)}</SvgText>
          </G>
        ))}
        {series.map((s) => (
          <Path key={s.name}
            d={s.values.map((p, i) => `${i ? 'L' : 'M'}${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ')}
            stroke={s.color} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
        ))}
        {marker && (
          <G>
            <Line x1={toX(marker.x)} x2={toX(marker.x)} y1={4} y2={h + 4} stroke={C.text} strokeDasharray="3 3" />
            <SvgText x={toX(marker.x) + 4} y={14} fill={C.text} fontSize={10}>{marker.label}</SvgText>
          </G>
        )}
        {xLabel && <SvgText x={pad + w / 2} y={height - 4} fill={C.faint} fontSize={10} textAnchor="middle">{xLabel}</SvgText>}
      </Svg>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 4, flexWrap: 'wrap' }}>
        {series.map((s) => (
          <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 3, borderRadius: 2, backgroundColor: s.color }} />
            <Text style={{ color: C.muted, fontSize: 11 }}>{s.name}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Explanation bars: positive contributions push toward "fall". */
export function FactorBars({ factors }: { factors: Factor[] }) {
  const maxAbs = Math.max(1e-6, ...factors.map((f) => Math.abs(f.contribution)));
  return (
    <View style={{ gap: 10 }}>
      {factors.map((f, i) => {
        const pos = f.contribution >= 0;
        const width = `${Math.max(4, (Math.abs(f.contribution) / maxAbs) * 100)}%` as const;
        return (
          <View key={`${f.feature}-${i}`} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: C.text, fontSize: 12, flex: 1 }} numberOfLines={1}>{f.label}</Text>
              <Text style={{ color: pos ? C.danger : C.teal, fontSize: 12, fontWeight: '700' }}>
                {pos ? '+' : ''}{(f.contribution * 100).toFixed(1)}%
              </Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.06)' }}>
              <View style={{ width, height: 6, borderRadius: 3, backgroundColor: pos ? C.danger : C.teal }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
