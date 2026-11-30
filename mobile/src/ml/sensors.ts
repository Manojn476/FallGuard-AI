// Motion sensor adapter.
// - Android / iOS: expo-sensors Accelerometer (g) + Gyroscope (rad/s -> deg/s).
// - Web: the browser's `devicemotion` event directly. expo-sensors' web modules cannot be
//   subscribed to (their addListener is missing in SDK 58) and the web "gyroscope" actually
//   reports acceleration, so we bypass them there.
import { Accelerometer, Gyroscope } from 'expo-sensors';
import { Platform } from 'react-native';

import { RAD_TO_DEG } from './config';

export type MotionSample = { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
export type MotionHandle = { stop: () => void; hasGyro: boolean };

const G = 9.80665;
const INTERVAL_MS = 20; // 50 Hz

async function startNative(onSample: (s: MotionSample) => void): Promise<MotionHandle | null> {
  const [accOk, gyrOk] = await Promise.all([
    Accelerometer.isAvailableAsync().catch(() => false),
    Gyroscope.isAvailableAsync().catch(() => false),
  ]);
  if (!accOk) return null;
  const subs: { remove: () => void }[] = [];
  let gyro = { x: 0, y: 0, z: 0 };
  let hasGyro = false;
  try {
    Accelerometer.setUpdateInterval(INTERVAL_MS);
    if (gyrOk) {
      Gyroscope.setUpdateInterval(INTERVAL_MS);
      subs.push(Gyroscope.addListener(({ x, y, z }) => {
        gyro = { x: x * RAD_TO_DEG, y: y * RAD_TO_DEG, z: z * RAD_TO_DEG };
      }));
      hasGyro = true;
    }
  } catch {
    hasGyro = false; // keep going with the accelerometer alone
  }
  try {
    subs.push(Accelerometer.addListener(({ x, y, z }) => {
      onSample({ ax: x, ay: y, az: z, gx: gyro.x, gy: gyro.y, gz: gyro.z });
    }));
  } catch {
    subs.forEach((s) => s.remove());
    return null;
  }
  return { hasGyro, stop: () => subs.forEach((s) => s.remove()) };
}

type MotionEventCtor = { requestPermission?: () => Promise<'granted' | 'denied'> };

async function startWeb(onSample: (s: MotionSample) => void): Promise<MotionHandle | null> {
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return null;
  // iOS Safari: must be requested from a user gesture (Start button / Start calibration).
  const ctor = DeviceMotionEvent as unknown as MotionEventCtor;
  if (typeof ctor.requestPermission === 'function') {
    try {
      if ((await ctor.requestPermission()) !== 'granted') return null;
    } catch {
      return null;
    }
  }
  let last = 0;
  const handler = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    const now = performance.now();
    if (now - last < INTERVAL_MS - 2) return; // throttle to ~50 Hz
    last = now;
    const r = e.rotationRate; // already deg/s on the web
    onSample({
      ax: a.x / G, ay: a.y / G, az: a.z / G,
      gx: r?.beta ?? 0, gy: r?.gamma ?? 0, gz: r?.alpha ?? 0,
    });
  };
  window.addEventListener('devicemotion', handler);
  return { hasGyro: true, stop: () => window.removeEventListener('devicemotion', handler) };
}

export function startMotion(onSample: (s: MotionSample) => void): Promise<MotionHandle | null> {
  return Platform.OS === 'web' ? startWeb(onSample) : startNative(onSample);
}
