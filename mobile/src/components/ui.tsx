import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { C, gradients, R, S } from '@/constants/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ---------- animated background with drifting glow orbs ---------- */
function Orb({ color, size, x, y, delay }: { color: string; size: number; x: number; y: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 9000 + delay, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: (t.value - 0.5) * 60 },
      { translateY: (0.5 - t.value) * 80 },
      { scale: 0.9 + t.value * 0.25 },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: 0.18 },
        Platform.OS === 'web' ? ({ filter: 'blur(60px)' } as ViewStyle) : null,
        style,
      ]}
    />
  );
}

export function Backdrop({ colors = gradients.screen, orbs = true }: { colors?: readonly [string, string, ...string[]]; orbs?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {orbs && (
        <>
          <Orb color={C.violet} size={320} x={-120} y={-60} delay={0} />
          <Orb color={C.teal} size={260} x={180} y={260} delay={2500} />
          <Orb color={C.pink} size={220} x={-60} y={560} delay={5000} />
        </>
      )}
    </View>
  );
}

export function Screen({
  children, scroll = true, padded = true, contentStyle,
}: { children: ReactNode; scroll?: boolean; padded?: boolean; contentStyle?: StyleProp<ViewStyle> }) {
  const inner = [padded && { paddingHorizontal: S.lg, paddingBottom: 120, paddingTop: S.sm }, contentStyle];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg0 }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {scroll ? (
          <ScrollView contentContainerStyle={inner} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, inner]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

/* ---------- typography ---------- */
export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ color: C.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.5 }, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ color: C.text, fontSize: 18, fontWeight: '700' }, style]}>{children}</Text>;
}
export function P({ children, style, muted = true }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean }) {
  return <Text style={[{ color: muted ? C.muted : C.text, fontSize: 14, lineHeight: 20 }, style]}>{children}</Text>;
}
export function Label({ children }: { children: ReactNode }) {
  return <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' }}>{children}</Text>;
}

/* ---------- cards & chips ---------- */
export function Card({ children, style, glow }: { children: ReactNode; style?: StyleProp<ViewStyle>; glow?: string }) {
  return (
    <View
      style={[
        {
          backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: glow ?? C.border,
          padding: S.lg, overflow: 'hidden',
        },
        glow ? { shadowColor: glow, shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } } : null,
        style,
      ]}>
      {children}
    </View>
  );
}

export function Pill({ text, color = C.teal, icon }: { text: string; color?: string; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: `${color}22`, borderWidth: 1, borderColor: `${color}55` }}>
      {icon && <Ionicons name={icon} size={12} color={color} />}
      <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function StatTile({ label, value, icon, color = C.teal }: { label: string; value: string; icon: IconName; color?: string }) {
  return (
    <View style={{ flex: 1, minWidth: 96, backgroundColor: C.card, borderRadius: R.md, borderWidth: 1, borderColor: C.border, padding: S.md, gap: 6 }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: `${color}22`, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: C.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

/* ---------- buttons ---------- */
export function Button({
  title, onPress, icon, variant = 'primary', loading, disabled, style, haptic = true,
}: {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  variant?: 'primary' | 'danger' | 'ghost' | 'success';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
}) {
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const colors =
    variant === 'danger' ? gradients.danger
      : variant === 'success' ? (['#34D399', '#10B981'] as const)
        : gradients.primary;
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {loading ? <ActivityIndicator color={variant === 'ghost' ? C.text : '#06121F'} /> : icon ? <Ionicons name={icon} size={18} color={variant === 'ghost' ? C.text : '#06121F'} /> : null}
      <Text style={{ color: variant === 'ghost' ? C.text : '#06121F', fontSize: 16, fontWeight: '800' }}>{title}</Text>
    </View>
  );
  return (
    <Animated.View style={[aStyle, { opacity: disabled ? 0.5 : 1 }, style]}>
      <Pressable
        disabled={disabled || loading}
        onPressIn={() => scale.set(withSpring(0.96))}
        onPressOut={() => scale.set(withSpring(1))}
        onPress={() => {
          if (haptic && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onPress?.();
        }}>
        {variant === 'ghost' ? (
          <View style={{ paddingVertical: 15, borderRadius: R.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.card }}>{content}</View>
        ) : (
          <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingVertical: 15, borderRadius: R.md }}>
            {content}
          </LinearGradient>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function IconButton({ icon, onPress, color = C.text }: { icon: IconName; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

/* ---------- inputs ---------- */
export function Field({ label, icon, error, ...props }: TextInputProps & { label: string; icon?: IconName; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: R.md, borderWidth: 1, borderColor: error ? C.danger : C.border, paddingHorizontal: 14 }}>
        {icon && <Ionicons name={icon} size={18} color={C.muted} />}
        <TextInput
          placeholderTextColor={C.faint}
          {...props}
          style={[{ flex: 1, color: C.text, fontSize: 15, paddingVertical: 14 }, props.style]}
        />
      </View>
      {error ? <Text style={{ color: C.danger, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: R.md, padding: 4, borderWidth: 1, borderColor: C.border }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={{ flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: active ? C.cardStrong : 'transparent', alignItems: 'center' }}>
            <Text style={{ color: active ? C.text : C.muted, fontWeight: '700', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- misc ---------- */
export function Blink({ children }: { children: ReactNode }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.35, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
  }, [o]);
  const s = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={s}>{children}</Animated.View>;
}

export function Notice({ icon = 'information-circle', color = C.warn, title, children }: { icon?: IconName; color?: string; title: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, padding: S.md, borderRadius: R.md, backgroundColor: `${color}14`, borderWidth: 1, borderColor: `${color}44` }}>
      <Ionicons name={icon} size={20} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color, fontWeight: '700' }}>{title}</Text>
        {children ? <Text style={{ color: C.muted, fontSize: 13, lineHeight: 18 }}>{children}</Text> : null}
      </View>
    </View>
  );
}
