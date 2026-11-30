import type { Calibration } from '@/ml/threshold';

export type EmergencyContact = {
  name: string;
  relation: string;
  email: string;
  phone: string;
};

export type UserProfile = {
  name: string;
  age: string;
  gender: string;
  heightCm: string;
  weightKg: string;
  phone: string;
  conditions: string;
  contacts: EmergencyContact[];
  calibration: Calibration;
  settings: {
    countdownSeconds: number;
    autoSms: boolean;
  };
  createdAt?: number;
};

export type Factor = { feature: string; label: string; contribution: number; value: number };

export type FallEventStatus = 'alerted' | 'false_alarm' | 'confirmed_fall' | 'help_sent';

export type FallEvent = {
  id: string;
  ts: number;
  prob: number;
  threshold: number;
  peakG: number;
  status: FallEventStatus;
  test: boolean;
  lat?: number | null;
  lng?: number | null;
  factors: Factor[];
  delivery?: {
    email?: string;
    sms?: string;
  };
};
