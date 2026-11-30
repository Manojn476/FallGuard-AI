// Optional FastAPI backend (SHAP explanations, server-side history, Twilio SMS, uploads).
// Detection never depends on it: everything critical runs on the phone.
const BASE = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const KEY = process.env.EXPO_PUBLIC_API_KEY;

export const apiConfigured = Boolean(BASE);
export const apiBase = BASE;

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  if (!BASE) throw new Error('EXPO_PUBLIC_API_URL is not set');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
    if (KEY) headers['X-API-Key'] = KEY;
    if (init.body && typeof init.body === 'string') headers['Content-Type'] = 'application/json';
    const res = await fetch(`${BASE}${path}`, { ...init, headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export type ShapItem = { feature: string; value: number; contribution: number };

export const api = {
  health: () => call<{ status: string; model: { loaded: boolean; source?: string }; sms_configured: boolean }>('/health', {}, 4000),
  explain: (features: number[]) =>
    call<{ prob: number; explanation: ShapItem[] }>('/explain', { method: 'POST', body: JSON.stringify({ features }) }),
  sms: (to: string[], message: string) =>
    call<{ sent: number; configured: boolean; errors: string[] }>('/alert/sms', {
      method: 'POST',
      body: JSON.stringify({ to, message }),
    }, 20000),
  logEvent: (ev: Record<string, unknown>) => call<{ id: string }>('/events', { method: 'POST', body: JSON.stringify(ev) }),
  feedback: (body: { user_id: string; event_id?: string; prob: number; verdict: 'false_alarm' | 'confirmed_fall' }) =>
    call('/feedback', { method: 'POST', body: JSON.stringify(body) }),
  upload: (file: { uri: string; name: string; mimeType?: string }, userId?: string) => {
    const form = new FormData();
    form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'text/plain' } as unknown as Blob);
    if (userId) form.append('user_id', userId);
    return call<UploadResult>('/upload', { method: 'POST', body: form }, 60000);
  },
};

export type UploadResult = {
  duration_s: number;
  windows: number;
  threshold: number;
  impact_gate_g: number;
  fall_detected: boolean;
  max_prob: number;
  max_prob_at_s: number;
  explanation: ShapItem[];
  timeline: { t: number; prob: number; peak_g: number; fall: boolean }[];
};
