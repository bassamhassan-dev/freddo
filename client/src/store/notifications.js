import { create } from 'zustand';
import { apiListNotifications, apiMarkAllRead } from '@/api/notifications.js';

// Sprint 42: the bell's state. Deliberately small - the server owns the
// truth (records + unread count) and this store is a cache of the latest
// page plus the live increments that arrive over the socket.
//
// `revision` bumps on every live event so screens that care (the admin
// orders board, a customer's order list) can refetch instead of polling.
export const useNotificationStore = create((set, get) => ({
  items: [],
  unread: 0,
  revision: 0,
  lastType: null,
  status: 'idle', // idle | ready | error

  async load() {
    try {
      const { data } = await apiListNotifications();
      set({ items: data.notifications || [], unread: data.unread || 0, status: 'ready' });
    } catch {
      set({ status: 'error' });
    }
  },

  // A live event. Deduped by id: the same notification can arrive twice
  // (socket + a load that raced it) and must count once.
  receive(notification) {
    if (!notification?.id) return;
    if (get().items.some((i) => i.id === notification.id)) return;
    set((s) => ({
      items: [notification, ...s.items].slice(0, 20),
      unread: s.unread + 1,
      revision: s.revision + 1,
      lastType: notification.type,
    }));
  },

  // Opening the bell marks everything read: the number is a "look here"
  // signal, not an archive the admin has to tidy up.
  async markAllRead() {
    if (get().unread === 0) return;
    set((s) => ({ items: s.items.map((i) => ({ ...i, read: true })), unread: 0 }));
    try {
      await apiMarkAllRead();
    } catch {
      // the next load() re-reads the real count; nothing to undo here
    }
  },

  reset() {
    set({ items: [], unread: 0, status: 'idle', lastType: null });
  },
}));
