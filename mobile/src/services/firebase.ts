// Firebase is configured through EXPO_PUBLIC_* variables in mobile/.env (see .env.example).
// If they are missing the app runs in "offline demo" mode: profile and history are kept on the
// device and email alerts are disabled.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

let app: FirebaseApp | null = null;
let auth: FirebaseAuth.Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  const existing = getApps().length > 0;
  app = existing ? getApp() : initializeApp(firebaseConfig);
  if (Platform.OS === 'web' || existing) {
    auth = FirebaseAuth.getAuth(app);
  } else {
    // getReactNativePersistence ships in Firebase's React Native build but is missing
    // from the web type definitions, hence the cast.
    const getRNPersistence = (FirebaseAuth as unknown as {
      getReactNativePersistence?: (s: typeof AsyncStorage) => FirebaseAuth.Persistence;
    }).getReactNativePersistence;
    auth = getRNPersistence
      ? FirebaseAuth.initializeAuth(app, { persistence: getRNPersistence(AsyncStorage) })
      : FirebaseAuth.getAuth(app);
  }
  db = getFirestore(app);
}

export { app, auth, db };
