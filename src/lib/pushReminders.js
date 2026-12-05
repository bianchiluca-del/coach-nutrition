import { supabase } from './supabaseClient';
import { creditsApiBase } from './aiCredits';

// Rappels push : abonnement du téléphone, préférences et test.
// iPhone : uniquement quand l'app est ouverte depuis l'écran d'accueil (iOS 16.4+).

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// Ce qu'il faut afficher au client selon son appareil.
export function pushAvailability() {
  if (pushSupported()) return Notification.permission === 'denied' ? 'denied' : 'ready';
  if (isIos() && !isStandalone()) return 'ios-install';
  return 'unsupported';
}

const toUint8 = base64 => {
  const normalized = base64.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized + '='.repeat((4 - (normalized.length % 4)) % 4));
  return Uint8Array.from(raw, char => char.charCodeAt(0));
};
const toB64url = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function workerFetch(path, options = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return fetch(`${creditsApiBase()}${path}`, { ...options, headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration('./');
  return existing || navigator.serviceWorker.register('./sw.js', { scope: './' });
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('./');
  return reg ? reg.pushManager.getSubscription() : null;
}

export const DEFAULT_REMINDERS = { evening_enabled: true, evening_time: '19:30', morning_enabled: true, morning_time: '07:30' };

export async function loadReminderSettings(userId) {
  const subscription = await currentSubscription();
  if (!subscription) return null;
  const { data } = await supabase.from('push_subscriptions')
    .select('evening_enabled, evening_time, morning_enabled, morning_time')
    .eq('user_id', userId).eq('endpoint', subscription.endpoint).maybeSingle();
  return data ? { ...data, evening_time: String(data.evening_time).slice(0, 5), morning_time: String(data.morning_time).slice(0, 5) } : null;
}

export async function enableReminders(userId, settings = DEFAULT_REMINDERS, { weighDays = [1, 3, 6] } = {}) {
  if (!pushSupported()) throw new Error('Les notifications ne sont pas disponibles sur cet appareil.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications refusées. Tu peux les autoriser dans les réglages du téléphone.');
  const configResponse = await workerFetch('/push/config');
  const { publicKey } = configResponse.ok ? await configResponse.json() : {};
  if (!publicKey) throw new Error('Les rappels ne sont pas encore activés côté serveur.');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const subscription = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toUint8(publicKey) });
  return saveReminderSettings(userId, settings, { subscription, weighDays });
}

export async function saveReminderSettings(userId, settings, { subscription, weighDays } = {}) {
  const sub = subscription || await currentSubscription();
  if (!sub) throw new Error('Rappels non activés sur ce téléphone.');
  const row = {
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: toB64url(sub.getKey('p256dh')),
    auth: toB64url(sub.getKey('auth')),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto',
    evening_enabled: Boolean(settings.evening_enabled),
    evening_time: settings.evening_time || DEFAULT_REMINDERS.evening_time,
    morning_enabled: Boolean(settings.morning_enabled),
    morning_time: settings.morning_time || DEFAULT_REMINDERS.morning_time,
    updated_at: new Date().toISOString(),
    ...(weighDays ? { weigh_days: weighDays } : {}),
  };
  const { error } = await supabase.from('push_subscriptions').upsert(row, { onConflict: 'endpoint' });
  if (error) throw error;
  return row;
}

export async function disableReminders() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
  await subscription.unsubscribe().catch(() => {});
}

// À chaque ouverture : série du jour et jours de pesée de la phase en cours.
export async function syncReminderSnapshot({ streak, dateKey, weighDays }) {
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  await supabase.from('push_subscriptions').update({
    streak_snapshot: Math.max(0, Number(streak) || 0),
    streak_snapshot_date: dateKey,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto',
    ...(Array.isArray(weighDays) && weighDays.length ? { weigh_days: weighDays } : {}),
  }).eq('endpoint', subscription.endpoint);
}

export async function sendTestReminder() {
  const response = await workerFetch('/push/test', { method: 'POST' });
  if (!response.ok) throw new Error('Le test n’a pas pu être envoyé. Réessaie dans un instant.');
  return response.json();
}
