import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FactorBars } from '@/components/charts';
import { Backdrop, Card, H1, H2, P, Pill, StatTile } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { mapsLink } from '@/services/alerts';
import { listEvents } from '@/services/store';
import type { FallEvent } from '@/services/types';
import { useAuth } from '@/state/auth';

const STATUS = {
  help_sent: { text: 'Help sent', color: C.danger, icon: 'megaphone' },
  confirmed_fall: { text: 'Confirmed fall', color: C.danger, icon: 'warning' },
  false_alarm: { text: "I'm OK", color: C.ok, icon: 'happy' },
  alerted: { text: 'Alerted', color: C.warn, icon: 'alert' },
} as const;

export default function History() {
  const { user, profile } = useAuth();
  const [events, setEvents] = useState<FallEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      setEvents(await listEvents(user.uid));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load history');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const real = events.filter((e) => !e.test);
  const falseAlarms = real.filter((e) => e.status === 'false_alarm').length;
  const helpSent = real.filter((e) => e.status === 'help_sent' || e.status === 'confirmed_fall').length;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg0 }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 120, gap: S.lg }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.teal} />}>
          <Animated.View entering={FadeInDown}>
            <H1>History</H1>
            <P>Every alert, how it ended, and why the model raised it.</P>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(100)} style={{ flexDirection: 'row', gap: S.sm }}>
            <StatTile icon="notifications" label="Alerts" value={`${real.length}`} />
            <StatTile icon="happy" label="False alarms" value={`${falseAlarms}`} color={C.ok} />
            <StatTile icon="megaphone" label="Help sent" value={`${helpSent}`} color={C.danger} />
          </Animated.View>
          {profile && (
            <Animated.View entering={FadeInDown.delay(150)}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <Ionicons name="trending-up" size={22} color={C.violet} />
                <Text style={{ color: C.muted, flex: 1, fontSize: 13 }}>
                  Your alarm limit is <Text style={{ color: C.text, fontWeight: '800' }}>{Math.round(profile.calibration.threshold * 100)}%</Text>.
                  Each “I’m OK” raises it slightly so similar movements stop triggering alerts.
                </Text>
              </Card>
            </Animated.View>
          )}
          {error ? <Text style={{ color: C.danger }}>{error}</Text> : null}
          {!loading && events.length === 0 && (
            <Card style={{ alignItems: 'center', gap: S.sm, paddingVertical: S.xxl }}>
              <Ionicons name="shield-checkmark" size={42} color={C.teal} />
              <H2>No alerts yet</H2>
              <P style={{ textAlign: 'center' }}>Detected falls and test alerts will appear here.</P>
            </Card>
          )}
          {events.map((e, i) => {
            const st = STATUS[e.status] ?? STATUS.alerted;
            const expanded = open === e.id;
            return (
              <Animated.View key={e.id} entering={FadeInDown.delay(Math.min(i, 8) * 60)} layout={LinearTransition}>
                <Pressable onPress={() => setOpen(expanded ? null : e.id)}>
                  <Card style={{ gap: S.md }} glow={expanded ? `${st.color}66` : undefined}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: `${st.color}22`, alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name={st.icon} size={22} color={st.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontWeight: '800' }}>{new Date(e.ts).toLocaleString()}</Text>
                        <Text style={{ color: C.muted, fontSize: 12 }}>
                          Risk {Math.round(e.prob * 100)}% · limit {Math.round(e.threshold * 100)}% · {e.peakG.toFixed(2)} g
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Pill text={st.text} color={st.color} />
                        {e.test && <Pill text="TEST" color={C.warn} />}
                      </View>
                    </View>
                    {expanded && (
                      <Animated.View entering={FadeInDown} style={{ gap: S.md }}>
                        {e.delivery?.email && <Detail icon="mail" text={e.delivery.email} />}
                        {e.delivery?.sms && <Detail icon="chatbubble" text={e.delivery.sms} />}
                        {e.lat != null && e.lng != null && (
                          <Pressable onPress={() => Linking.openURL(mapsLink({ lat: e.lat!, lng: e.lng! }))}>
                            <Detail icon="location" text={`${e.lat.toFixed(5)}, ${e.lng.toFixed(5)} - open in Maps`} color={C.cyan} />
                          </Pressable>
                        )}
                        {e.factors?.length ? (
                          <>
                            <Text style={{ color: C.muted, fontWeight: '700', fontSize: 12 }}>TOP FACTORS</Text>
                            <FactorBars factors={e.factors} />
                          </>
                        ) : null}
                      </Animated.View>
                    )}
                  </Card>
                </Pressable>
              </Animated.View>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function Detail({ icon, text, color = C.muted }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={{ color, fontSize: 13, flex: 1 }}>{text}</Text>
    </View>
  );
}
