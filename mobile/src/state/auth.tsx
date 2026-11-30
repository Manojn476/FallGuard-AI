import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut as fbSignOut,
} from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { auth, isFirebaseConfigured } from '@/services/firebase';
import { loadProfile, saveProfile as persistProfile } from '@/services/store';
import type { UserProfile } from '@/services/types';

type AuthUser = { uid: string; email: string | null; offline: boolean };

type AuthState = {
  ready: boolean;
  user: AuthUser | null;
  profile: UserProfile | null;
  /** profile exists with a name and at least one emergency contact */
  onboarded: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  startOfflineDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  saveProfile: (p: UserProfile) => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);
const OFFLINE_KEY = 'fallguard:offline-user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const hydrate = useCallback(async (u: AuthUser | null) => {
    setUser(u);
    if (!u) {
      setProfile(null);
      return;
    }
    try {
      setProfile(await loadProfile(u.uid));
    } catch (e) {
      console.warn('profile load failed', e);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (auth) {
      return onAuthStateChanged(auth, async (fbUser) => {
        await hydrate(fbUser ? { uid: fbUser.uid, email: fbUser.email, offline: false } : null);
        setReady(true);
      });
    }
    AsyncStorage.getItem(OFFLINE_KEY)
      .then((v) => hydrate(v ? { uid: v, email: null, offline: true } : null))
      .finally(() => setReady(true));
  }, [hydrate]);

  const value = useMemo<AuthState>(() => ({
    ready,
    user,
    profile,
    onboarded: Boolean(profile?.name && profile.contacts.length > 0),
    signIn: async (email, password) => {
      if (!auth) throw new Error('Firebase is not configured. Use offline demo or add your keys to .env');
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    signUp: async (email, password) => {
      if (!auth) throw new Error('Firebase is not configured. Use offline demo or add your keys to .env');
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    },
    resetPassword: async (email) => {
      if (!auth) throw new Error('Firebase is not configured');
      await sendPasswordResetEmail(auth, email.trim());
    },
    startOfflineDemo: async () => {
      const uid = 'offline-user';
      await AsyncStorage.setItem(OFFLINE_KEY, uid);
      await hydrate({ uid, email: null, offline: true });
    },
    signOut: async () => {
      if (user?.offline || !auth) {
        await AsyncStorage.removeItem(OFFLINE_KEY);
        await hydrate(null);
        return;
      }
      await fbSignOut(auth);
    },
    saveProfile: async (p) => {
      if (!user) throw new Error('Not signed in');
      await persistProfile(user.uid, p);
      setProfile(p);
    },
  }), [ready, user, profile, hydrate]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

export { isFirebaseConfigured };

export function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-email': 'That email address looks invalid.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/email-already-in-use': 'An account already exists with that email.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/network-request-failed': 'Network error - check your connection.',
    'auth/too-many-requests': 'Too many attempts. Try again in a minute.',
  };
  return map[code] ?? (e instanceof Error ? e.message : 'Something went wrong');
}
