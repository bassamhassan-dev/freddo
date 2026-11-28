import { request } from './client.js';

// Sprint 42: the notification API, thin like every other api/* module.
// The server decides what a person may see (their own records only); this
// file just carries the calls.

export async function apiListNotifications(limit = 20) {
  return request(`/api/notifications?limit=${limit}`);
}

export async function apiUnreadCount() {
  return request('/api/notifications/unread');
}

export async function apiMarkNotificationRead(id) {
  return request(`/api/notifications/${id}/read`, { method: 'POST' });
}

export async function apiMarkAllRead() {
  return request('/api/notifications/read-all', { method: 'POST' });
}

// --- Web Push (admins) ----------------------------------------------------

export async function apiPushKey() {
  return request('/api/notifications/push/key');
}

export async function apiSubscribePush(subscription) {
  return request('/api/notifications/push/subscribe', { method: 'POST', body: { subscription } });
}

export async function apiUnsubscribePush(endpoint) {
  return request('/api/notifications/push/unsubscribe', { method: 'POST', body: { endpoint } });
}
