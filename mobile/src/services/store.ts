// Profile + event persistence: Firestore when Firebase is configured, device storage otherwise.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc,
} from 'firebase/firestore';

import { DEFAULT_CALIBRATION } from '@/ml/threshold';

import { db } from './firebase';
import type { FallEvent, UserProfile } from './types';

export const emptyProfile = (): UserProfile => ({
  name: '',
  age: '',
  gender: '',
  heightCm: '',
  weightKg: '',
  phone: '',
  conditions: '',
  contacts: [],
  calibration: { ...DEFAULT_CALIBRATION },
  settings: { countdownSeconds: 30, autoSms: true },
});

const localKey = (uid: string, k: string) => `fallguard:${uid}:${k}`;

// Firestore rejects `undefined` values.
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export async function loadProfile(uid: string): Promise<UserProfile | null> {
  if (db) {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? { ...emptyProfile(), ...(snap.data() as UserProfile) } : null;
  }
  const raw = await AsyncStorage.getItem(localKey(uid, 'profile'));
  return raw ? { ...emptyProfile(), ...JSON.parse(raw) } : null;
}

export async function saveProfile(uid: string, profile: UserProfile): Promise<void> {
  const data = clean({ ...profile, createdAt: profile.createdAt ?? Date.now() });
  if (db) {
    await setDoc(doc(db, 'users', uid), data, { merge: true });
    return;
  }
  await AsyncStorage.setItem(localKey(uid, 'profile'), JSON.stringify(data));
}

export async function saveEvent(uid: string, ev: FallEvent): Promise<void> {
  if (db) {
    await setDoc(doc(db, 'users', uid, 'events', ev.id), clean(ev));
    return;
  }
  const list = await listEvents(uid);
  const next = [ev, ...list.filter((e) => e.id !== ev.id)].slice(0, 200);
  await AsyncStorage.setItem(localKey(uid, 'events'), JSON.stringify(next));
}

export async function patchEvent(uid: string, id: string, patch: Partial<FallEvent>): Promise<void> {
  if (db) {
    await updateDoc(doc(db, 'users', uid, 'events', id), clean(patch) as Record<string, unknown>);
    return;
  }
  const list = await listEvents(uid);
  await AsyncStorage.setItem(
    localKey(uid, 'events'),
    JSON.stringify(list.map((e) => (e.id === id ? { ...e, ...patch } : e))),
  );
}

export async function listEvents(uid: string): Promise<FallEvent[]> {
  if (db) {
    const q = query(collection(db, 'users', uid, 'events'), orderBy('ts', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FallEvent);
  }
  const raw = await AsyncStorage.getItem(localKey(uid, 'events'));
  return raw ? JSON.parse(raw) : [];
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
