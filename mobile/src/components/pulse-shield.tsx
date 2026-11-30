import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

import { C } from '@/constants/theme';

function Ring({ active, delay, color, size }: { active: boolean; delay: number; color: string; size: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (active) {
      p.value = 0;
      p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
    } else {
      cancelAnimation(p);
      p.value = withTiming(0, { duration: 300 });
    }
  }, [active, delay, p]);
  const style = useAnimatedStyle(() => ({
    opacity: active ? 0.55 * (1 - p.value) : 0,
    transform: [{ scale: 1 + p.value * 0.75 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color }, style]}
    />
  );
}

/** Animated status orb: pulsing rings while monitoring, breathing while idle. */
export function PulseShield({ active, color = C.teal, icon = 'shield-checkmark', size = 150, label }: {
  active: boolean; color?: string; icon?: React.ComponentProps<typeof Ionicons>['name']; size?: number; label?: string;
}) {
  const breathe = useSharedValue(1);
  const spin = useSharedValue(0);
  useEffect(() => {
    breathe.value = withRepeat(withSequence(withTiming(1.05, { duration: 1400 }), withTiming(1, { duration: 1400 })), -1);
    spin.value = withRepeat(withTiming(360, { duration: active ? 6000 : 16000, easing: Easing.linear }), -1, false);
  }, [active, breathe, spin]);
  const core = useAnimatedStyle(() => ({ transform: [{ scale: breathe.value }] }));
  const halo = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <View style={{ width: size * 1.9, height: size * 1.9, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 800, 1600].map((d) => <Ring key={d} active={active} delay={d} color={color} size={size} />)}
      <Animated.View style={[{ position: 'absolute', width: size * 1.22, height: size * 1.22, borderRadius: size, padding: 2 }, halo]}>
        <LinearGradient
          colors={[color, 'transparent', C.violet, 'transparent']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: size, opacity: active ? 0.9 : 0.35 }}
        />
      </Animated.View>
      <Animated.View style={[{ width: size * 1.14, height: size * 1.14, borderRadius: size, backgroundColor: C.bg1, alignItems: 'center', justifyContent: 'center' }, core]}>
        <LinearGradient
          colors={active ? [`${color}55`, `${C.violet}33`] : ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.02)']}
          style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: active ? `${color}88` : C.border }}>
          <Ionicons name={icon} size={size * 0.38} color={active ? color : C.muted} />
          {label ? (
            <Animated.Text style={{ color: active ? color : C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 2, marginTop: 6 }}>
              {label}
            </Animated.Text>
          ) : null}
        </LinearGradient>
      </Animated.View>
    </View>
  );
}
