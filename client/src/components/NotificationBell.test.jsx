import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuthStore } from '@/store/auth.js';
import { useNotificationStore } from '@/store/notifications.js';

// Sprint 42: the bell is the visible end of the notification pipeline.
// These tests pin the three promises the admin relies on: the count comes
// from the server (so a missed socket event is not a missed order), a live
// event updates badge + tab title with no sound by default, and the sound
// switch only turns on from a real tap.

let socketHandlers = {};
const fakeSocket = {
  connected: true,
  on: (event, fn) => {
    socketHandlers[event] = fn;
  },
  off: (event) => {
    delete socketHandlers[event];
  },
};

vi.mock('@/api/chatSocket.js', () => ({
  getChatSocket: () => fakeSocket,
  closeChatSocket: () => {},
}));
vi.mock('@/api/client.js', () => ({
  getAccessToken: () => 'tok',
  request: vi.fn(),
  setUnauthorizedHandler: () => {},
}));

const apiListNotifications = vi.fn();
const apiMarkAllRead = vi.fn();
vi.mock('@/api/notifications.js', () => ({
  apiListNotifications: (...args) => apiListNotifications(...args),
  apiMarkAllRead: (...args) => apiMarkAllRead(...args),
  apiMarkNotificationRead: vi.fn(),
  apiPushKey: vi.fn(async () => ({ data: { publicKey: 'test-key' } })),
  apiSubscribePush: vi.fn(),
  apiUnsubscribePush: vi.fn(),
}));
vi.mock('@/lib/push.js', () => ({
  pushState: async () => 'off',
  enablePush: vi.fn(async () => 'on'),
  disablePush: vi.fn(async () => 'off'),
}));

const { default: NotificationBell } = await import('./NotificationBell.jsx');

const bell = (lang = 'ar') =>
  render(
    <MemoryRouter>
      <NotificationBell lang={lang} />
    </MemoryRouter>
  );

const asAdmin = () =>
  useAuthStore.setState({ user: { id: 'u-admin', role: 'admin', name: 'باسم' }, status: 'authed' });
const asCustomer = () =>
  useAuthStore.setState({ user: { id: 'u-cust', role: 'customer', name: 'عميل' }, status: 'authed' });

describe('NotificationBell (Sprint 42)', () => {
  beforeEach(() => {
    socketHandlers = {};
    localStorage.clear();
    document.title = 'Freddo Cafe';
    useNotificationStore.getState().reset();
    apiListNotifications.mockReset().mockResolvedValue({
      data: {
        unread: 2,
        notifications: [
          {
            id: 'n1',
            type: 'order_new',
            title: { ar: 'طلب جديد', en: 'New order' },
            body: { ar: 'FR-1 · 85 ج.م', en: 'FR-1 · 85 EGP' },
            link: '/admin?tab=orders',
            read: false,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    apiMarkAllRead.mockReset().mockResolvedValue({ data: { marked: 2 } });
    asAdmin();
  });

  it('reads the server-backed count on load and puts it in the tab title', async () => {
    bell();
    await waitFor(() => expect(screen.getByLabelText('الإشعارات (2)')).toBeTruthy());
    expect(document.title).toBe('(2) Freddo Cafe');
  });

  it('a live event raises the badge and the title without any sound', async () => {
    bell();
    await waitFor(() => expect(screen.getByLabelText('الإشعارات (2)')).toBeTruthy());

    act(() => {
      socketHandlers['notification:new']({
        unread: 3,
        notification: {
          id: 'n2',
          type: 'reservation_new',
          title: { ar: 'حجز جديد', en: 'New reservation' },
          body: { ar: 'بكرة 7 · 2 أفراد', en: 'tomorrow 7 · 2 guests' },
          link: '/admin?tab=reservations',
          read: false,
          createdAt: new Date().toISOString(),
        },
      });
    });

    await waitFor(() => expect(screen.getByLabelText('الإشعارات (3)')).toBeTruthy());
    expect(document.title).toBe('(3) Freddo Cafe');
    // Silent by default: the preference was never turned on.
    expect(localStorage.getItem('freddo-notif-sound')).toBe(null);
  });

  it('opening the bell marks everything read and clears the title', async () => {
    bell();
    await waitFor(() => expect(screen.getByLabelText('الإشعارات (2)')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('الإشعارات (2)'));

    await waitFor(() => expect(apiMarkAllRead).toHaveBeenCalled());
    await waitFor(() => expect(document.title).toBe('Freddo Cafe'));
    expect(screen.getByText('طلب جديد')).toBeTruthy();
    expect(screen.getByText('الطلبات')).toBeTruthy();
  });

  it('sound is opt-in and the switch persists the choice', async () => {
    bell();
    await waitFor(() => expect(screen.getByLabelText('الإشعارات (2)')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('الإشعارات (2)'));

    const toggle = screen.getByText('شغّل الصوت');
    fireEvent.click(toggle);
    expect(localStorage.getItem('freddo-notif-sound')).toBe('1');
    await waitFor(() => expect(screen.getByText('الصوت شغال')).toBeTruthy());
  });

  it('offers phone notifications to an admin', async () => {
    bell();
    await waitFor(() => expect(screen.getByLabelText('الإشعارات (2)')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('الإشعارات (2)'));
    expect(screen.getByText('شغّل إشعارات الموبايل')).toBeTruthy();
  });

  it('hides the phone-notification switch from a customer', async () => {
    apiListNotifications.mockResolvedValue({ data: { unread: 0, notifications: [] } });
    asCustomer();
    bell();
    await waitFor(() => expect(screen.getByLabelText('الإشعارات')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('الإشعارات'));
    expect(screen.queryByText('شغّل إشعارات الموبايل')).toBe(null);
    expect(screen.getByText('مفيش إشعارات لسه')).toBeTruthy();
  });
});
