import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Card, H1, IconButton, Notice, P, Pill, Screen } from '@/components/ui';
import { C, S } from '@/constants/theme';
import { getLocation, hospitalsLink, type Coords } from '@/services/alerts';

const KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  rating?: number;
  openNow?: boolean;
  distanceKm: number;
};

function haversineKm(a: Coords, b: { lat: number; lng: number }) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Google Places API (New) - Nearby Search for hospitals. */
async function searchHospitals(c: Coords): Promise<Place[]> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': KEY!,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.rating,places.currentOpeningHours.openNow',
    },
    body: JSON.stringify({
      includedTypes: ['hospital'],
      maxResultCount: 15,
      rankPreference: 'DISTANCE',
      locationRestriction: { circle: { center: { latitude: c.lat, longitude: c.lng }, radius: 10000 } },
    }),
  });
  if (!res.ok) throw new Error(`Places API ${res.status}`);
  const json = await res.json();
  type Raw = {
    id: string; displayName?: { text: string }; formattedAddress?: string; location: { latitude: number; longitude: number };
    nationalPhoneNumber?: string; rating?: number; currentOpeningHours?: { openNow?: boolean };
  };
  return ((json.places ?? []) as Raw[]).map((p) => ({
    id: p.id,
    name: p.displayName?.text ?? 'Hospital',
    address: p.formattedAddress ?? '',
    lat: p.location.latitude,
    lng: p.location.longitude,
    phone: p.nationalPhoneNumber,
    rating: p.rating,
    openNow: p.currentOpeningHours?.openNow,
    distanceKm: haversineKm(c, { lat: p.location.latitude, lng: p.location.longitude }),
  }));
}

export default function Hospitals() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  const handle = useCallback(async (c: Coords | null) => {
    setError('');
    setCoords(c);
    if (!c) {
      setError('Location unavailable. Allow location access to see nearby hospitals.');
      setState('error');
      return;
    }
    if (!KEY) {
      setState('ready');
      return;
    }
    try {
      setPlaces(await searchHospitals(c));
      setState('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
      setState('error');
    }
  }, []);

  useEffect(() => {
    getLocation().then(handle);
  }, [handle]);

  const retry = () => {
    setState('loading');
    getLocation().then(handle);
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.sm }}>
        <IconButton icon="chevron-back" onPress={() => router.back()} />
        <H1 style={{ fontSize: 24 }}>Nearby hospitals</H1>
      </View>

      <View style={{ marginTop: S.lg, gap: S.md }}>
        <Button title="Call emergency services (112)" icon="call" variant="danger" onPress={() => Linking.openURL('tel:112')} />
        <Button title="Open hospitals in Google Maps" icon="map" variant="ghost" onPress={() => Linking.openURL(hospitalsLink(coords))} />
      </View>

      <View style={{ marginTop: S.xl, gap: S.md }}>
        {state === 'loading' && (
          <View style={{ alignItems: 'center', gap: S.md, paddingVertical: S.xxl }}>
            <ActivityIndicator color={C.teal} size="large" />
            <P>Finding care near you…</P>
          </View>
        )}
        {state === 'error' && (
          <>
            <Notice icon="warning" color={C.danger} title="Couldn't search">{error}</Notice>
            <Button title="Try again" icon="refresh" variant="ghost" onPress={retry} />
          </>
        )}
        {state === 'ready' && !KEY && (
          <Notice title="In-app list disabled">
            Add EXPO_PUBLIC_GOOGLE_MAPS_API_KEY (Places API) to list hospitals here. The Google Maps button above works without it.
          </Notice>
        )}
        {places.map((p, i) => (
          <Animated.View key={p.id} entering={FadeInDown.delay(i * 70)}>
            <Card style={{ gap: S.sm }}>
              <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'flex-start' }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: `${C.pink}22`, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="medkit" size={20} color={C.pink} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.text, fontWeight: '800' }}>{p.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{p.address}</Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                    <Pill text={`${p.distanceKm.toFixed(1)} km`} color={C.cyan} icon="navigate" />
                    {p.rating ? <Pill text={`${p.rating.toFixed(1)}`} color={C.warn} icon="star" /> : null}
                    {p.openNow !== undefined && <Pill text={p.openNow ? 'Open now' : 'Closed'} color={p.openNow ? C.ok : C.danger} />}
                  </View>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.sm }}>
                <Button title="Directions" icon="navigate" style={{ flex: 1 }}
                  onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&destination_place_id=${p.id}`)} />
                {p.phone && <Button title="Call" icon="call" variant="ghost" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${p.phone}`)} />}
              </View>
            </Card>
          </Animated.View>
        ))}
      </View>
    </Screen>
  );
}
