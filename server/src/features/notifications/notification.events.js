import User from '../auth/user.model.js';
import * as notifications from './notification.service.js';
import { pushToUsers } from './push.service.js';
import { isUserOnline } from '../chat/chat.socket.js';
import {
  sendAdminNewOrderEmail,
  sendAdminOrderCancelledEmail,
  sendAdminNewReservationEmail,
  sendAdminReservationCancelledEmail,
  sendAdminContactEmail,
  sendReservationReceivedEmail,
  sendReservationStatusEmail,
  sendOrderStatusEmail,
  sendChatReplyEmail,
} from '../../services/mail.service.js';

// Sprint 42, the domain half: which event tells whom, in what words, on
// which channel.
//
// Three channels, one order of importance:
//   1. the record   - always, awaited, so it exists before the request ends
//   2. the socket   - only for tabs open right now (inside notifyAdmins)
//   3. email + push - fired in the background: a slow mail server or a dead
//      push endpoint must never delay a checkout or a reservation.
//
// Everything is wrapped in safe(): a notification is a courtesy, never a
// reason for an order to fail.

async function safe(label, fn) {
  try {
    return await fn();
  } catch (err) {
    console.error(`[notify] ${label} failed: ${err.message}`);
    return null;
  }
}

const SECTIONS = {
  orders: { ar: 'الطلبات', en: 'Orders' },
  reservations: { ar: 'الحجوزات', en: 'Reservations' },
  messages: { ar: 'الرسائل', en: 'Messages' },
};

// One payload shape for the phone. The service worker picks the language
// from the device, so an English phone gets English and Bassam's Arabic
// phone gets Arabic - from the same send.
function push(docs, payload, section) {
  if (!docs?.length) return;
  const body = {
    type: payload.type,
    title: payload.title,
    body: payload.body,
    details: SECTIONS[section],
    url: payload.link,
    tag: `${payload.type}:${payload.refId || ''}`,
  };
  pushToUsers(docs.map((d) => d.recipient), body).catch(() => {});
}

const ORDER_STATUS_TEXT = {
  pending: { ar: 'طلبك وصلنا وفي انتظار التأكيد', en: 'Your order is waiting for confirmation' },
  confirmed: { ar: 'اتأكد وجاي على المطبخ', en: 'Confirmed and heading to the kitchen' },
  preparing: { ar: 'بنعمله دلوقتي ☕', en: 'We are making it now' },
  ready: { ar: 'جاهز! تعالى استلمه', en: 'Ready - come and pick it up' },
  completed: { ar: 'اتسلم، شكراً ليك ❤️', en: 'Completed - thank you' },
  cancelled: { ar: 'اتلغى', en: 'Cancelled' },
};

// A "ready" delivery order is not waiting at the counter, so it says so.
function orderStatusLabel(order, status) {
  const label = ORDER_STATUS_TEXT[status];
  if (!label) return null;
  if (status === 'ready' && order.fulfillmentType === 'delivery') {
    return { ar: 'جاهز وطالع للتوصيل', en: 'Out for delivery' };
  }
  return label;
}

// No email on 'completed': the customer is standing at the counter holding
// the cup. Every other change is worth an email; all of them are worth an
// in-app notification.
const ORDER_EMAIL_STATUSES = new Set(['confirmed', 'preparing', 'ready', 'cancelled']);

const RESERVATION_STATUS_TEXT = {
  pending: { ar: 'حجزك مستني التأكيد', en: 'Your reservation is waiting for confirmation' },
  confirmed: { ar: 'حجزك اتأكد ✅ مستنيينك', en: 'Your reservation is confirmed - see you soon' },
  completed: { ar: 'شكراً لزيارتك ❤️', en: 'Thanks for visiting' },
  no_show: { ar: 'مسجل إن الحجز مجاش', en: 'Your reservation was marked as a no-show' },
  cancelled: { ar: 'حجزك اتلغى', en: 'Your reservation was cancelled' },
};

const fulfillment = (order) =>
  order.fulfillmentType === 'delivery'
    ? { ar: 'توصيل', en: 'Delivery' }
    : { ar: 'استلام', en: 'Pickup' };

const userIdOf = (doc) => doc?.user?._id || doc?.user;

// --- Orders ---------------------------------------------------------------

export function orderPlaced(order) {
  return safe('order placed', async () => {
    const f = fulfillment(order);
    const payload = {
      type: 'order_new',
      title: { ar: 'طلب جديد', en: 'New order' },
      body: {
        ar: `${order.orderNumber} · ${order.total} ج.م · ${f.ar}`,
        en: `${order.orderNumber} · ${order.total} EGP · ${f.en}`,
      },
      link: '/admin?tab=orders',
      refId: String(order._id),
    };
    const admins = await notifications.notifyAdmins(payload);
    void sendAdminNewOrderEmail(order);
    push(admins, payload, 'orders');
  });
}

export function orderCancelledByCustomer(order) {
  return safe('order cancelled', async () => {
    const name = order.customer?.name || '';
    const payload = {
      type: 'order_cancelled',
      title: { ar: 'العميل لغى طلب', en: 'Order cancelled by customer' },
      body: {
        ar: `${order.orderNumber} · ${name}`.trim(),
        en: `${order.orderNumber} · ${name}`.trim(),
      },
      link: '/admin?tab=orders',
      refId: String(order._id),
    };
    const admins = await notifications.notifyAdmins(payload);
    void sendAdminOrderCancelledEmail(order);
    push(admins, payload, 'orders');
  });
}

export function orderStatusChanged(order, status) {
  return safe('order status', async () => {
    const label = orderStatusLabel(order, status);
    const userId = userIdOf(order);
    if (!label || !userId) return;
    await notifications.notifyUser(userId, {
      type: 'order_status',
      title: { ar: `طلبك ${order.orderNumber}`, en: `Order ${order.orderNumber}` },
      body: label,
      link: `/orders/${order._id}`,
      refId: String(order._id),
    });
    if (ORDER_EMAIL_STATUSES.has(status)) {
      const user = await User.findById(userId).select('name email').lean();
      if (user?.email) void sendOrderStatusEmail(user, order, label);
    }
  });
}

// --- Reservations ---------------------------------------------------------

export function reservationPlaced(reservation, customer) {
  return safe('reservation placed', async () => {
    const when = `${reservation.date} ${reservation.time}`;
    const adminPayload = {
      type: 'reservation_new',
      title: { ar: 'حجز جديد', en: 'New reservation' },
      body: {
        ar: `${when} · ${reservation.guestCount} أفراد · ${customer?.name || ''}`.trim(),
        en: `${when} · ${reservation.guestCount} guests · ${customer?.name || ''}`.trim(),
      },
      link: '/admin?tab=reservations',
      refId: String(reservation._id),
    };
    const admins = await notifications.notifyAdmins(adminPayload);
    void sendAdminNewReservationEmail(reservation, customer);
    push(admins, adminPayload, 'reservations');

    // The customer hears back immediately, even before the admin confirms:
    // otherwise booking feels like shouting into the void.
    const customerPayload = {
      type: 'reservation_new',
      title: { ar: 'حجزك وصلنا', en: 'Reservation received' },
      body: {
        ar: `${when} · ${reservation.guestCount} أفراد`,
        en: `${when} · ${reservation.guestCount} guests`,
      },
      link: '/reservations',
      refId: String(reservation._id),
    };
    if (customer?._id) await notifications.notifyUser(customer._id, customerPayload);
    if (customer?.email) void sendReservationReceivedEmail(customer, reservation);
  });
}

export function reservationCancelledByCustomer(reservation, customer) {
  return safe('reservation cancelled', async () => {
    const name = customer?.name || '';
    const payload = {
      type: 'reservation_cancelled',
      title: { ar: 'العميل لغى حجز', en: 'Reservation cancelled by customer' },
      body: {
        ar: `${reservation.date} ${reservation.time} · ${name}`.trim(),
        en: `${reservation.date} ${reservation.time} · ${name}`.trim(),
      },
      link: '/admin?tab=reservations',
      refId: String(reservation._id),
    };
    const admins = await notifications.notifyAdmins(payload);
    void sendAdminReservationCancelledEmail(reservation, customer);
    push(admins, payload, 'reservations');
  });
}

export function reservationStatusChanged(reservation, status) {
  return safe('reservation status', async () => {
    const label = RESERVATION_STATUS_TEXT[status];
    const userId = userIdOf(reservation);
    if (!label || !userId) return;
    await notifications.notifyUser(userId, {
      type: 'reservation_status',
      title: { ar: `حجزك ${reservation.reservationNumber}`, en: `Reservation ${reservation.reservationNumber}` },
      body: label,
      link: '/reservations',
      refId: String(reservation._id),
    });
    const user = await User.findById(userId).select('name email').lean();
    if (user?.email) void sendReservationStatusEmail(user, reservation, label);
  });
}

// --- Contact form ---------------------------------------------------------

export function contactReceived(message) {
  return safe('contact message', async () => {
    const payload = {
      type: 'contact_new',
      title: { ar: 'رسالة جديدة', en: 'New message' },
      body: {
        ar: `${message.name} · ${message.subject}`,
        en: `${message.name} · ${message.subject}`,
      },
      link: '/admin?tab=messages',
      refId: String(message._id),
    };
    const admins = await notifications.notifyAdmins(payload);
    void sendAdminContactEmail(message);
    push(admins, payload, 'messages');
  });
}

// --- Chat -----------------------------------------------------------------
// Sprint 43 changed an S42 decision: chat used to sit outside the bell
// ("it already has a socket and an unread counter"). That only held while the
// admin was looking at the chat tab, and failed everywhere else - another tab,
// a phone in a pocket, a customer waiting on a reply. Chat now raises the same
// channels as everything else, with two rules that keep it quiet:
//   - one record per conversation per 5 minutes, not one per message; the
//     exact count still lives in the chat tab's unread counter, so nothing is
//     lost and nothing is said twice;
//   - the customer gets an email only when no tab of theirs is open, so an
//     active conversation never turns into a mailbox.
// The window is in memory, like the login rate limit: one server, and a
// restart only means the next message is allowed through.
const CHAT_WINDOW_MS = 5 * 60 * 1000;
const chatQuietUntil = new Map();

function inChatWindow(key) {
  const now = Date.now();
  if ((chatQuietUntil.get(key) || 0) > now) return true;
  chatQuietUntil.set(key, now + CHAT_WINDOW_MS);
  if (chatQuietUntil.size > 500) {
    for (const [k, until] of chatQuietUntil) if (until < now) chatQuietUntil.delete(k);
  }
  return false;
}

// Tests need a clean window between cases.
export function clearChatWindows() {
  chatQuietUntil.clear();
}

export function chatMessage({ conversationId, senderRole, senderName, customerId, preview }) {
  return safe('chat message', async () => {
    const text = String(preview || '').slice(0, 120);
    if (inChatWindow(`${senderRole}:${conversationId}`)) return;

    if (senderRole === 'customer') {
      const payload = {
        type: 'chat_new',
        title: { ar: 'رسالة جديدة', en: 'New message' },
        body: { ar: `${senderName || 'عميل'}: ${text}`, en: `${senderName || 'A customer'}: ${text}` },
        link: '/admin?tab=chat',
        refId: String(conversationId),
      };
      const admins = await notifications.notifyAdmins(payload);
      push(admins, payload, 'messages');
      return;
    }

    if (!customerId) return;
    await notifications.notifyUser(customerId, {
      type: 'chat_reply',
      title: { ar: 'رد من فريدو', en: 'Reply from Freddo' },
      body: { ar: text, en: text },
      link: '/?chat=open',
      refId: String(conversationId),
    });
    // An open chat tab is the notification; the email is for a closed one.
    if (isUserOnline(customerId)) return;
    const user = await User.findById(customerId).select('name email').lean();
    if (user?.email) void sendChatReplyEmail(user, text);
  });
}
