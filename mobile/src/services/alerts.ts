// Emergency dispatch: location -> email (Firebase Trigger Email) -> SMS (Twilio via backend,
// falling back to the phone's SMS composer).
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';

import { api, apiConfigured } from './api';
import { db } from './firebase';
import type { UserProfile } from './types';

export type Coords = { lat: number; lng: number; accuracy?: number | null };

export const mapsLink = (c: Coords) => `https://www.google.com/maps?q=${c.lat},${c.lng}`;
export const hospitalsLink = (c?: Coords | null) =>
  c ? `https://www.google.com/maps/search/hospitals/@${c.lat},${c.lng},14z` : 'https://www.google.com/maps/search/hospitals+near+me';

export async function ensureLocationPermission(): Promise<boolean> {
  const cur = await Location.getForegroundPermissionsAsync();
  if (cur.granted) return true;
  const req = await Location.requestForegroundPermissionsAsync();
  return req.granted;
}

export async function getLocation(): Promise<Coords | null> {
  try {
    if (!(await ensureLocationPermission())) return null;
    const timeout = new Promise<null>((r) => setTimeout(() => r(null), 12000));
    const fresh = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);
    const pos = (await Promise.race([fresh, timeout])) ?? (await Location.getLastKnownPositionAsync());
    return pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy } : null;
  } catch {
    return null;
  }
}

export function buildMessage(profile: UserProfile, coords: Coords | null, prob: number, test: boolean) {
  const who = profile.name || 'A FallGuard user';
  const when = new Date().toLocaleString();
  const where = coords ? `Location: ${mapsLink(coords)}` : 'Location: unavailable (permission denied or no GPS fix)';
  const prefix = test ? '[TEST ALERT - no action needed] ' : '';
  const sms = `${prefix}FallGuard AI: ${who} may have FALLEN at ${when} and did not respond. ${where} - Please check on them now.`;
  const subject = `${prefix}Possible fall detected - ${who}`;
  const contactsList = profile.contacts.map((c) => c.name).join(', ');
  const text = [
    `${prefix}FallGuard AI detected a possible fall for ${who}.`,
    '',
    `Time: ${when}`,
    where,
    `Confidence: ${(prob * 100).toFixed(0)}%`,
    profile.phone ? `Their phone: ${profile.phone}` : '',
    profile.conditions ? `Medical notes: ${profile.conditions}` : '',
    '',
    `They did not cancel the alert within ${profile.settings.countdownSeconds} seconds.`,
    `Emergency contacts notified: ${contactsList}`,
    coords ? `Nearby hospitals: ${hospitalsLink(coords)}` : '',
  ].filter(Boolean).join('\n');
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border-radius:16px;overflow:hidden;border:1px solid #eee">
    <div style="background:linear-gradient(135deg,#FF4D6D,#8B5CF6);color:#fff;padding:24px">
      <div style="font-size:13px;opacity:.85">${test ? 'TEST ALERT · no action needed' : 'EMERGENCY ALERT'}</div>
      <div style="font-size:22px;font-weight:bold;margin-top:4px">Possible fall detected</div>
      <div style="margin-top:4px">${escapeHtml(who)} did not respond to the safety check.</div>
    </div>
    <div style="padding:24px;color:#222;line-height:1.6">
      <p><b>Time:</b> ${escapeHtml(when)}<br/><b>Confidence:</b> ${(prob * 100).toFixed(0)}%
      ${profile.phone ? `<br/><b>Their phone:</b> <a href="tel:${escapeHtml(profile.phone)}">${escapeHtml(profile.phone)}</a>` : ''}
      ${profile.conditions ? `<br/><b>Medical notes:</b> ${escapeHtml(profile.conditions)}` : ''}</p>
      ${coords
        ? `<p><a href="${mapsLink(coords)}" style="display:inline-block;background:#FF4D6D;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Open location in Google Maps</a></p>
           <p><a href="${hospitalsLink(coords)}">Hospitals near this location</a></p>`
        : '<p><b>Location unavailable.</b></p>'}
      <p style="font-size:12px;color:#888">Sent automatically by FallGuard AI.</p>
    </div>
  </div>`;
  return { sms, subject, text, html };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Queues an email via the Firebase "Trigger Email from Firestore" extension. */
export async function sendEmail(uid: string, to: string[], msg: { subject: string; text: string; html: string }) {
  if (!db) return 'Firebase not configured (offline demo) - email skipped';
  if (!to.length) return 'No contact email addresses';
  await addDoc(collection(db, 'mail'), {
    to,
    uid,
    message: { subject: msg.subject, text: msg.text, html: msg.html },
    createdAt: serverTimestamp(),
  });
  return `Email queued to ${to.length} contact${to.length > 1 ? 's' : ''}`;
}

export async function sendSms(numbers: string[], body: string, autoSms: boolean): Promise<string> {
  if (!numbers.length) return 'No contact phone numbers';
  if (autoSms && apiConfigured) {
    try {
      const r = await api.sms(numbers, body);
      if (r.configured && r.sent > 0) return `SMS sent automatically to ${r.sent} contact${r.sent > 1 ? 's' : ''}`;
    } catch {
      // fall through to the composer
    }
  }
  if (await SMS.isAvailableAsync()) {
    await SMS.sendSMSAsync(numbers, body);
    return 'SMS composer opened';
  }
  return 'SMS not available on this device';
}
