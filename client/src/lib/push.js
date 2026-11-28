import { apiPushKey, apiSubscribePush, apiUnsubscribePush } from '@/api/notifications.js';

// Sprint 42: Web Push from the browser side - the only way an admin hears
// about a new order while the site is closed.
//
// The honest limits, repeated in the walkthrough and in the UI text:
//  - it needs HTTPS (localhost counts as secure, so testing works);
//  - on iPhone it only works after the site is added to the home screen
//    (iOS 16.4+), because Safari does not expose push to normal tabs;
//  - the sound is the phone's own notification sound. A web push cannot
//    choose or replace it - that is the OS's call, not the site's.

export function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)')?.matches === true || navigator.standalone === true;
}

export async function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

// 'on' | 'off' | 'blocked' | 'unsupported' | 'ios-install' | 'unconfigured'
export async function pushState() {
  if (!pushSupported()) return 'unsupported';
  if (isIos() && !isStandalone()) return 'ios-install';
  if (Notification.permission === 'denied') return 'blocked';
  const registration = await registerServiceWorker();
  if (!registration) return 'unsupported';
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return 'off';
  // A subscription can exist while the server has no keys (or lost the
  // row): ask the server before promising the admin it will ring.
  try {
    const { data } = await apiPushKey();
    if (!data?.publicKey) return 'unconfigured';
  } catch {
    return 'off';
  }
  return 'on';
}

export async function enablePush() {
  if (!pushSupported()) return 'unsupported';
  if (isIos() && !isStandalone()) return 'ios-install';

  const { data } = await apiPushKey();
  if (!data?.publicKey) return 'unconfigured';

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'blocked';

  const registration = await registerServiceWorker();
  if (!registration) return 'unsupported';

  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(data.publicKey),
    }));
  await apiSubscribePush(subscription.toJSON());
  return 'on';
}

export async function disablePush() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'off';
  const registration = await navigator.serviceWorker.getRegistration?.();
  const subscription = registration && (await registration.pushManager.getSubscription());
  if (!subscription) return 'off';
  try {
    await apiUnsubscribePush(subscription.endpoint);
  } catch {
    // the server row may already be gone (410 cleanup); the browser side
    // still has to unsubscribe
  }
  await subscription.unsubscribe().catch(() => {});
  return 'off';
}

// VAPID public keys travel as base64url; PushManager wants bytes.
export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}
