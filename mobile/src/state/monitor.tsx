// Live fall monitoring: sensors -> sliding 3 s windows every 0.5 s -> Random Forest ->
// personalized threshold + impact gate -> alert.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';

import { STEP_MS } from '@/ml/config';
import { analyze, forest, SampleBuffer, type WindowResult } from '@/ml/detector';
import { startMotion, type MotionHandle } from '@/ml/sensors';
import { featureLabel } from '@/ml/labels';
import { adaptAfterFalseAlarm, calibrate, DEFAULT_CALIBRATION, type Calibration } from '@/ml/threshold';
import type { Factor } from '@/services/types';

import { useAuth } from './auth';

export type MonitorStatus = 'idle' | 'monitoring' | 'calibrating';

export type PendingAlert = {
  id: string;
  ts: number;
  prob: number;
  peakG: number;
  threshold: number;
  factors: Factor[];
  features: number[];
  test: boolean;
};

type Live = {
  acc: number[];
  gyro: number[];
  prob: number;
  peakG: number;
  rateHz: number;
  windows: number;
  maxProb: number;
};

type MonitorState = {
  status: MonitorStatus;
  live: Live;
  calibration: Calibration;
  calProgress: number;
  sensorsAvailable: boolean | null;
  pendingAlert: PendingAlert | null;
  start: () => Promise<void>;
  stop: () => void;
  startCalibration: (seconds?: number) => Promise<void>;
  cancelCalibration: () => void;
  triggerTestAlert: () => void;
  resolveAlert: (verdict: 'false_alarm' | 'help') => Promise<void>;
};

const Ctx = createContext<MonitorState | null>(null);
const EMPTY_LIVE: Live = { acc: [], gyro: [], prob: 0, peakG: 0, rateHz: 0, windows: 0, maxProb: 0 };
const COOLDOWN_MS = 20000;

function toFactors(features: number[]): Factor[] {
  return forest.explain(features, 6).factors.map((f) => ({
    feature: f.feature,
    label: featureLabel(f.feature),
    contribution: f.contribution,
    value: f.value,
  }));
}

export function MonitorProvider({ children }: { children: ReactNode }) {
  const { profile, saveProfile } = useAuth();
  const [status, setStatus] = useState<MonitorStatus>('idle');
  const [live, setLive] = useState<Live>(EMPTY_LIVE);
  const [calProgress, setCalProgress] = useState(0);
  const [pendingAlert, setPendingAlert] = useState<PendingAlert | null>(null);
  const [sensorsAvailable, setSensorsAvailable] = useState<boolean | null>(null);

  const calibration = profile?.calibration ?? DEFAULT_CALIBRATION;
  const calRef = useRef(calibration);
  const profileRef = useRef(profile);
  useEffect(() => {
    calRef.current = calibration;
    profileRef.current = profile;
  }, [calibration, profile]);

  const buffer = useRef(new SampleBuffer());
  const motion = useRef<MotionHandle | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef<ReturnType<typeof setInterval>[]>([]);
  const statusRef = useRef<MonitorStatus>('idle');
  const alertRef = useRef<PendingAlert | null>(null);
  const cooldownUntil = useRef(0);
  const stats = useRef({ windows: 0, maxProb: 0, last: null as WindowResult | null });
  const calData = useRef({ probs: [] as number[], peaks: [] as number[], start: 0, duration: 0, resume: false });

  const setStatusBoth = (s: MonitorStatus) => {
    statusRef.current = s;
    setStatus(s);
  };

  const raiseAlert = useCallback((r: WindowResult, test: boolean) => {
    if (alertRef.current) return;
    const a: PendingAlert = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      ts: Date.now(),
      prob: r.prob,
      peakG: r.peakG,
      threshold: calRef.current.threshold,
      factors: toFactors(r.features),
      features: r.features,
      test,
    };
    alertRef.current = a;
    setPendingAlert(a);
    router.push('/alert');
  }, []);

  const finishCalibration = useCallback(async () => {
    // Calibration flows straight into live monitoring with the new personal threshold.
    setStatusBoth('monitoring');
    setCalProgress(1);
    const { probs, peaks } = calData.current;
    const next = calibrate(probs, peaks, calRef.current);
    const p = profileRef.current;
    if (p) await saveProfile({ ...p, calibration: next });
  }, [saveProfile]);

  const detectTick = useCallback(() => {
    const w = buffer.current.window();
    if (!w) return;
    const r = analyze(w);
    stats.current.windows += 1;
    stats.current.last = r;
    stats.current.maxProb = Math.max(stats.current.maxProb, r.prob);

    if (statusRef.current === 'calibrating') {
      const c = calData.current;
      c.probs.push(r.prob);
      c.peaks.push(r.peakG);
      const progress = Math.min(1, (Date.now() - c.start) / c.duration);
      setCalProgress(progress);
      if (progress >= 1) void finishCalibration();
      return;
    }
    if (statusRef.current !== 'monitoring' || alertRef.current || Date.now() < cooldownUntil.current) return;
    const cal = calRef.current;
    if (r.peakG >= cal.impactGateG && r.prob >= cal.threshold) raiseAlert(r, false);
  }, [finishCalibration, raiseAlert]);

  const uiTick = useCallback(() => {
    const { acc, gyro: g } = buffer.current.recentMagnitudes(4, 120);
    const last = stats.current.last;
    setLive({
      acc,
      gyro: g,
      prob: last?.prob ?? 0,
      peakG: last?.peakG ?? 0,
      rateHz: buffer.current.rateHz(),
      windows: stats.current.windows,
      maxProb: stats.current.maxProb,
    });
  }, []);

  const stopSensors = useCallback(() => {
    motion.current?.stop();
    motion.current = null;
    timers.current.forEach(clearInterval);
    timers.current = [];
    if (watchdog.current) clearTimeout(watchdog.current);
    watchdog.current = null;
    buffer.current.clear();
    deactivateKeepAwake('fallguard-monitor').catch(() => {});
  }, []);

  const startSensors = useCallback(async () => {
    if (motion.current) return true;
    const handle = await startMotion((m) => buffer.current.push({ t: Date.now(), ...m }));
    if (!handle) {
      setSensorsAvailable(false);
      return false;
    }
    motion.current = handle;
    timers.current.push(setInterval(detectTick, STEP_MS), setInterval(uiTick, 100));
    activateKeepAwakeAsync('fallguard-monitor').catch(() => {});
    // Some devices (e.g. laptops in a browser) report motion support but never send data.
    watchdog.current = setTimeout(() => {
      watchdog.current = null;
      if (motion.current && buffer.current.length === 0) {
        stopSensors();
        setSensorsAvailable(false);
        setStatusBoth('idle');
        setCalProgress(0);
        setLive(EMPTY_LIVE);
      } else if (motion.current) {
        setSensorsAvailable(true);
      }
    }, 3000);
    return true;
  }, [detectTick, uiTick, stopSensors]);

  const start = useCallback(async () => {
    stats.current = { windows: 0, maxProb: 0, last: null };
    if (await startSensors()) setStatusBoth('monitoring');
  }, [startSensors]);

  const stop = useCallback(() => {
    stopSensors();
    setStatusBoth('idle');
    setLive(EMPTY_LIVE);
  }, [stopSensors]);

  const startCalibration = useCallback(async (seconds = 90) => {
    calData.current = { probs: [], peaks: [], start: Date.now(), duration: seconds * 1000, resume: statusRef.current === 'monitoring' };
    setCalProgress(0);
    if (await startSensors()) setStatusBoth('calibrating');
  }, [startSensors]);

  const cancelCalibration = useCallback(() => {
    setCalProgress(0);
    setStatusBoth(calData.current.resume ? 'monitoring' : 'idle');
    if (!calData.current.resume) stopSensors();
  }, [stopSensors]);

  const triggerTestAlert = useCallback(() => {
    const w = buffer.current.window();
    const r = w ? analyze(w) : { t: Date.now(), prob: 0, peakG: 0, features: new Array(120).fill(0) };
    raiseAlert({ ...r, prob: Math.max(r.prob, calRef.current.threshold) }, true);
  }, [raiseAlert]);

  const resolveAlert = useCallback(async (verdict: 'false_alarm' | 'help') => {
    const a = alertRef.current;
    alertRef.current = null;
    setPendingAlert(null);
    cooldownUntil.current = Date.now() + COOLDOWN_MS;
    buffer.current.clear();
    const p = profileRef.current;
    if (a && !a.test && verdict === 'false_alarm' && p) {
      await saveProfile({ ...p, calibration: adaptAfterFalseAlarm(p.calibration ?? DEFAULT_CALIBRATION, a.prob) });
    }
  }, [saveProfile]);

  // The provider is keyed by user id (see _layout), so sign-out remounts it; release sensors on unmount.
  useEffect(() => stopSensors, [stopSensors]);

  const value = useMemo<MonitorState>(() => ({
    status, live, calibration, calProgress, sensorsAvailable, pendingAlert,
    start, stop, startCalibration, cancelCalibration, triggerTestAlert, resolveAlert,
  }), [status, live, calibration, calProgress, sensorsAvailable, pendingAlert,
    start, stop, startCalibration, cancelCalibration, triggerTestAlert, resolveAlert]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMonitor() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMonitor outside MonitorProvider');
  return v;
}
