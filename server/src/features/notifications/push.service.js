import * as webpush from 'web-push';
import PushSubscription from './pushSubscription.model.js';

// Sprint 42: Web Push for admins - the only way to reach a phone while the
// website is closed. This is the one new dependency of the sprint, and it
// is not replaceable by hand: a push payload has to be encrypted with
// RFC 8291 (ECDH + HKDF + AES128GCM) and signed with VAPID (RFC 8292).
// Writing that by hand would be cryptography nobody asked for.
//
// Configured entirely from the environment, exactly like SMTP:
//   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT
// Without them every function here is a no-op, so a fresh clone boots and
// works (in-app notifications + email) and the admin turns push on later.

const publicKey = () => process.env.VAPID_PUBLIC_KEY || '';
const privateKey = () => process.env.VAPID_PRIVATE_KEY || '';
const subject = () => process.env.VAPID_SUBJECT || 'mailto:no-reply@freddo.local';

let configuredFor = '';

export function vapidPublicKey() {
  return publicKey();
}

export function pushConfigured() {
  if (!publicKey() || !privateKey()) return false;
  const fingerprint = `${publicKey()}:${privateKey()}:${subject()}`;
  if (fingerprint !== configuredFor) {
    try {
      webpush.setVapidDetails(subject(), publicKey(), privateKey());
      configuredFor = fingerprint;
    } catch (err) {
      // Bad keys must never crash a request path - they only turn push off.
      console.error(`[push] invalid VAPID keys: ${err.message}`);
      return false;
    }
  }
  return true;
}

// The browser hands us { endpoint, keys: { p256dh, auth } } straight from
// PushManager.subscribe(). Shape is validated here so a malformed body can
// never poison the collection.
export async function saveSubscription(user, subscription, userAgent) {
  const endpoint = typeof subscription?.endpoint === 'string' ? subscription.endpoint : '';
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!/^https:\/\//.test(endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string') {
    return null;
  }
  return PushSubscription.findOneAndUpdate(
    { endpoint },
    {
      user: user._id,
      keys: { p256dh, auth },
      userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : undefined,
      lastSeenAt: new Date(),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export async function removeSubscription(user, endpoint) {
  const result = await PushSubscription.deleteOne({ user: user._id, endpoint: String(endpoint || '') });
  return result.deletedCount || 0;
}

// Delivery, with the transport injectable so tests can exercise the 410
// path without talking to a real push service.
// 404/410 means the subscription is dead (app uninstalled, browser data
// cleared, endpoint rotated) - the row is deleted so we stop paying for it.
export async function deliver(payload, subscriptions, sender = webpush.sendNotification) {
  let sent = 0;
  let removed = 0;
  for (const sub of subscriptions) {
    try {
      await sender({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload));
      sent += 1;
    } catch (err) {
      const status = err?.statusCode;
      if (status === 404 || status === 410) {
        removed += 1;
        await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
      } else {
        console.error(`[push] send failed (${status || 'no status'}): ${err?.message || err}`);
      }
    }
  }
  return { sent, removed };
}

export async function pushToUsers(userIds, payload) {
  if (!pushConfigured() || !userIds?.length) return { sent: 0, removed: 0 };
  const subs = await PushSubscription.find({ user: { $in: userIds } }).lean();
  if (subs.length === 0) return { sent: 0, removed: 0 };
  return deliver(payload, subs);
}
