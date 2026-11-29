import './env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createServer } from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as connectSocket } from 'socket.io-client';
import { generateVAPIDKeys } from 'web-push';
import app from '../src/app.js';
import User from '../src/features/auth/user.model.js';
import MenuItem from '../src/features/menu/menuItem.model.js';
import Table from '../src/features/reservations/table.model.js';
import Order from '../src/features/orders/order.model.js';
import Reservation from '../src/features/reservations/reservation.model.js';
import Notification from '../src/features/notifications/notification.model.js';
import PushSubscription from '../src/features/notifications/pushSubscription.model.js';
import { attachChatSocket } from '../src/features/chat/chat.socket.js';
import { deliver, pushConfigured } from '../src/features/notifications/push.service.js';
import { clearChatWindows } from '../src/features/notifications/notification.events.js';
import { outbox } from '../src/services/mail.service.js';
import { ROLES } from '../src/utils/roles.js';
import { signAccessToken } from '../src/utils/tokens.js';

// Sprint 42: notifications end to end - the record, who may read it, the
// live socket event, the emails, and Web Push delivery/cleanup.
//
// The admin address is configuration: set here to a test address so the
// assertions never depend on a real .env.
process.env.ADMIN_NOTIFY_EMAIL = 'owner@freddo.test';
const VAPID = generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = VAPID.publicKey;
process.env.VAPID_PRIVATE_KEY = VAPID.privateKey;

let mongod;
let server;
let baseUrl;

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function makeUser(email, role = ROLES.CUSTOMER, extra = {}) {
  const passwordHash = await User.hashPassword('secret123');
  const user = await User.create({ name: `User ${email}`, email, passwordHash, role, emailVerifiedAt: new Date(), ...extra });
  return { user, token: signAccessToken(user) };
}

function openSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = connectSocket(baseUrl, { auth: { token }, transports: ['websocket'] });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

const mailsTo = (email) => outbox.filter((m) => m.to === email);

function tomorrowDate() {
  return new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  server = createServer(app);
  attachChatSocket(server);
  await new Promise((resolve) => {
    server.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
  await MenuItem.create({
    slug: 'notif-latte',
    name: { ar: 'لاتيه', en: 'Latte' },
    description: { ar: 'و', en: 'd' },
    category: { slug: 'hot-coffee', name: { ar: 'قهوة', en: 'Coffee' } },
    basePrice: 50,
    variants: [],
    addOns: [],
    isAvailable: true,
    isDrink: true,
  });
});

beforeEach(async () => {
  await User.deleteMany({});
  await Notification.deleteMany({});
  await PushSubscription.deleteMany({});
  await Order.deleteMany({});
  await Reservation.deleteMany({});
  await Table.deleteMany({});
  await Table.create([{ number: 'T1', capacity: 2 }, { number: 'T6', capacity: 8 }]);
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongod.stop();
});

async function placeOrder(customer) {
  const res = await api('/api/orders', {
    method: 'POST',
    token: customer.token,
    body: { phone: '01012345678', lines: [{ slug: 'notif-latte', qty: 1 }] },
  });
  assert.equal(res.status, 201);
  return res.body.data.order;
}

test('a new order records a notification for every admin, emails them, and never addresses the customer', async () => {
  const admin = await makeUser('admin1@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('buyer@freddo.test');
  const order = await placeOrder(customer);

  const adminNotes = await Notification.find({ recipient: admin.user._id }).lean();
  assert.equal(adminNotes.length, 1);
  assert.equal(adminNotes[0].type, 'order_new');
  assert.equal(adminNotes[0].link, '/admin?tab=orders');
  assert.equal(adminNotes[0].refId, String(order._id));
  assert.ok(adminNotes[0].body.ar.includes(order.orderNumber));

  // The customer got their own confirmation email (Sprint 33) but no
  // admin notification of any kind.
  assert.equal(await Notification.countDocuments({ recipient: customer.user._id }), 0);
  assert.ok(mailsTo('owner@freddo.test').some((m) => m.subject.includes(order.orderNumber)));
  assert.ok(mailsTo('buyer@freddo.test').some((m) => m.subject.includes(order.orderNumber)));
});

test('an admin status change notifies and emails the customer; the admin gets nothing new', async () => {
  const admin = await makeUser('admin2@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('status@freddo.test');
  const order = await placeOrder(customer);
  const adminBefore = await Notification.countDocuments({ recipient: admin.user._id });

  const moved = await api(`/api/admin/orders/${order._id}/status`, {
    method: 'POST',
    token: admin.token,
    body: { to: 'confirmed' },
  });
  assert.equal(moved.status, 200);

  const mine = await api('/api/notifications', { token: customer.token });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.unread, 1);
  assert.equal(mine.body.data.notifications[0].type, 'order_status');
  assert.equal(mine.body.data.notifications[0].link, `/orders/${order._id}`);

  assert.ok(mailsTo('status@freddo.test').some((m) => m.subject.includes('Order update')));
  assert.equal(await Notification.countDocuments({ recipient: admin.user._id }), adminBefore);
});

test('a customer cancellation tells the admin', async () => {
  const admin = await makeUser('admin3@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('canceller@freddo.test');
  const order = await placeOrder(customer);
  await Notification.deleteMany({}); // drop the order_new noise

  const cancelled = await api(`/api/orders/${order._id}/cancel`, { method: 'POST', token: customer.token });
  assert.equal(cancelled.status, 200);

  const adminNotes = await Notification.find({ recipient: admin.user._id }).lean();
  assert.equal(adminNotes.length, 1);
  assert.equal(adminNotes[0].type, 'order_cancelled');
});

test('a reservation notifies both sides and emails both sides', async () => {
  const admin = await makeUser('admin4@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('booker@freddo.test');

  const res = await api('/api/reservations', {
    method: 'POST',
    token: customer.token,
    body: { date: tomorrowDate(), time: '19:00', guestCount: 2 },
  });
  assert.equal(res.status, 201);

  const adminNotes = await Notification.find({ recipient: admin.user._id }).lean();
  assert.equal(adminNotes.length, 1);
  assert.equal(adminNotes[0].type, 'reservation_new');
  assert.equal(adminNotes[0].link, '/admin?tab=reservations');

  const customerNotes = await Notification.find({ recipient: customer.user._id }).lean();
  assert.equal(customerNotes.length, 1);
  assert.equal(customerNotes[0].link, '/reservations');

  assert.ok(mailsTo('owner@freddo.test').some((m) => m.subject.includes('حجز جديد')));
  assert.ok(mailsTo('booker@freddo.test').some((m) => m.subject.includes('حجزك')));
});

test('confirming a reservation notifies and emails the customer', async () => {
  const admin = await makeUser('admin5@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('confirmed@freddo.test');
  const created = await api('/api/reservations', {
    method: 'POST',
    token: customer.token,
    body: { date: tomorrowDate(), time: '19:00', guestCount: 2 },
  });
  const reservation = created.body.data.reservation;
  const table = await Table.findOne({ capacity: 2 });
  await Notification.deleteMany({});

  const confirmed = await api(`/api/admin/reservations/${reservation._id}/status`, {
    method: 'POST',
    token: admin.token,
    body: { to: 'confirmed', tableId: String(table._id) },
  });
  assert.equal(confirmed.status, 200);

  const mine = await Notification.find({ recipient: customer.user._id }).lean();
  assert.equal(mine.length, 1);
  assert.equal(mine[0].type, 'reservation_status');
  assert.ok(mailsTo('confirmed@freddo.test').some((m) => m.subject.includes('Reservation update')));
});

test('a contact message reaches the staff inbox, the bell and the admin email', async () => {
  const admin = await makeUser('admin6@freddo.test', ROLES.ADMIN);
  const res = await api('/api/contact', {
    method: 'POST',
    body: { name: 'زائر', email: 'guest@example.com', subject: 'سؤال', message: 'مفتوحين لحد امتى؟' },
  });
  assert.equal(res.status, 201);

  const adminNotes = await Notification.find({ recipient: admin.user._id }).lean();
  assert.equal(adminNotes.length, 1);
  assert.equal(adminNotes[0].type, 'contact_new');
  assert.equal(adminNotes[0].link, '/admin?tab=messages');
  assert.ok(mailsTo('owner@freddo.test').some((m) => m.subject.includes('رسالة جديدة')));
});

test('notifications are private: another account cannot list or mark them', async () => {
  const admin = await makeUser('admin7@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('nosy@freddo.test');
  const adminNote = await Notification.create({
    recipient: admin.user._id,
    type: 'order_new',
    title: { ar: 'طلب جديد', en: 'New order' },
    body: { ar: 'FR-1', en: 'FR-1' },
    link: '/admin?tab=orders',
  });

  const mine = await api('/api/notifications', { token: customer.token });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.notifications.length, 0);
  assert.equal(mine.body.data.unread, 0);

  const steal = await api(`/api/notifications/${adminNote._id}/read`, { method: 'POST', token: customer.token });
  assert.equal(steal.status, 404);

  const guest = await api('/api/notifications');
  assert.equal(guest.status, 401);
});

test('read-all clears the unread count', async () => {
  const customer = await makeUser('reader@freddo.test');
  await Notification.create([
    { recipient: customer.user._id, type: 'order_status', title: { ar: 'أ', en: 'a' }, link: '/orders' },
    { recipient: customer.user._id, type: 'order_status', title: { ar: 'ب', en: 'b' }, link: '/orders' },
  ]);
  const before = await api('/api/notifications/unread', { token: customer.token });
  assert.equal(before.body.data.unread, 2);

  const marked = await api('/api/notifications/read-all', { method: 'POST', token: customer.token });
  assert.equal(marked.status, 200);
  assert.equal(marked.body.data.marked, 2);

  const after = await api('/api/notifications/unread', { token: customer.token });
  assert.equal(after.body.data.unread, 0);
});

test('the live event reaches the admin socket and never a customer socket', async () => {
  const admin = await makeUser('admin8@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('listener@freddo.test');
  const adminSocket = await openSocket(admin.token);
  const customerSocket = await openSocket(customer.token);

  const adminEvent = new Promise((resolve) => adminSocket.on('notification:new', resolve));
  let customerGot = false;
  customerSocket.on('notification:new', () => { customerGot = true; });

  await placeOrder(customer);
  const payload = await adminEvent;
  assert.equal(payload.notification.type, 'order_new');
  assert.equal(payload.unread, 1);

  // Give a leaked event a moment to show up before declaring the customer clean.
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(customerGot, false, 'a customer socket must never receive an admin notification');

  adminSocket.close();
  customerSocket.close();
});

test('push subscribe is admin-only, stores the device, and reports when unconfigured', async () => {
  const admin = await makeUser('admin9@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('pushno@freddo.test');
  const subscription = {
    endpoint: 'https://push.example.test/send/abc',
    keys: { p256dh: 'BPublicKeyMaterial', auth: 'authSecret' },
  };

  const forbidden = await api('/api/notifications/push/subscribe', {
    method: 'POST',
    token: customer.token,
    body: { subscription },
  });
  assert.equal(forbidden.status, 403);

  const key = await api('/api/notifications/push/key', { token: admin.token });
  assert.equal(key.status, 200);
  assert.equal(key.body.data.publicKey, VAPID.publicKey);

  const saved = await api('/api/notifications/push/subscribe', {
    method: 'POST',
    token: admin.token,
    body: { subscription },
  });
  assert.equal(saved.status, 201);
  const stored = await PushSubscription.findOne({ endpoint: subscription.endpoint }).lean();
  assert.ok(stored);
  assert.equal(String(stored.user), String(admin.user._id));

  // Subscribing the same endpoint twice updates instead of duplicating.
  await api('/api/notifications/push/subscribe', { method: 'POST', token: admin.token, body: { subscription } });
  assert.equal(await PushSubscription.countDocuments({ endpoint: subscription.endpoint }), 1);

  const malformed = await api('/api/notifications/push/subscribe', {
    method: 'POST',
    token: admin.token,
    body: { subscription: { endpoint: 'nope' } },
  });
  assert.equal(malformed.status, 400);

  // Without keys the feature says so instead of pretending.
  const savedKey = process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PUBLIC_KEY;
  assert.equal(pushConfigured(), false);
  const unconfigured = await api('/api/notifications/push/subscribe', {
    method: 'POST',
    token: admin.token,
    body: { subscription },
  });
  assert.equal(unconfigured.status, 503);
  process.env.VAPID_PUBLIC_KEY = savedKey;
});

test('a dead subscription (410) is deleted instead of retried forever', async () => {
  const admin = await makeUser('admin10@freddo.test', ROLES.ADMIN);
  await PushSubscription.create({
    user: admin.user._id,
    endpoint: 'https://push.example.test/send/dead',
    keys: { p256dh: 'key', auth: 'auth' },
  });
  const sub = await PushSubscription.findOne({ endpoint: 'https://push.example.test/send/dead' }).lean();

  const removed = await deliver({ title: 'x' }, [sub], async () => {
    throw Object.assign(new Error('gone'), { statusCode: 410 });
  });
  assert.equal(removed.removed, 1);
  assert.equal(await PushSubscription.countDocuments({}), 0);

  await PushSubscription.create({
    user: admin.user._id,
    endpoint: 'https://push.example.test/send/alive',
    keys: { p256dh: 'key', auth: 'auth' },
  });
  const alive = await PushSubscription.findOne({ endpoint: 'https://push.example.test/send/alive' }).lean();
  let payloadSeen = null;
  const sent = await deliver({ title: 'طلب جديد' }, [alive], async (_sub, body) => {
    payloadSeen = body;
    return { statusCode: 201 };
  });
  assert.equal(sent.sent, 1);
  assert.ok(payloadSeen.includes('طلب جديد'));
  assert.equal(await PushSubscription.countDocuments({}), 1);
});

test('the notification never breaks the thing it announces', async () => {
  const customer = await makeUser('nobody@freddo.test');
  // No admin exists at all: the order still succeeds, the customer email
  // still goes out, and nothing throws.
  const order = await placeOrder(customer);
  assert.ok(order.orderNumber);
  assert.equal(await Notification.countDocuments({}), 0);
});

// --- Sprint 43: chat raises notifications too ---------------------------------
// S42 kept chat out of the bell ("it has a socket and a counter"). That left a
// customer waiting with nobody looking at the chat tab, so chat now creates a
// record for admins, pushes to them, and answers the customer - one record per
// conversation per five minutes, and an email only while their tab is closed.

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('a customer chat message notifies every admin once per conversation window', async () => {
  clearChatWindows();
  const admin = await makeUser('chatadmin1@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('chatter1@freddo.test');

  const first = await api('/api/chat/mine/messages', { method: 'POST', token: customer.token, body: { text: 'ممكن أطلب؟' } });
  assert.equal(first.status, 201);
  const second = await api('/api/chat/mine/messages', { method: 'POST', token: customer.token, body: { text: 'ولو عايز توصيل؟' } });
  assert.equal(second.status, 201);

  const adminNotes = await Notification.find({ recipient: admin.user._id }).lean();
  assert.equal(adminNotes.length, 1, 'one record per conversation per window, not one per message');
  assert.equal(adminNotes[0].type, 'chat_new');
  assert.equal(adminNotes[0].link, '/admin?tab=chat');
  assert.ok(adminNotes[0].body.ar.includes('ممكن أطلب'));
  assert.equal(await Notification.countDocuments({ recipient: customer.user._id }), 0);
});

test('a customer chat message over the socket notifies admins too', async () => {
  clearChatWindows();
  const admin = await makeUser('chatadmin2@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('chatter2@freddo.test');
  const socket = await openSocket(customer.token);
  try {
    const ack = await socket.emitWithAck('chat:send', { text: 'من السوكت' });
    assert.equal(ack.ok, true);
    await wait(120);
    const adminNotes = await Notification.find({ recipient: admin.user._id }).lean();
    assert.equal(adminNotes.length, 1);
    assert.equal(adminNotes[0].type, 'chat_new');
  } finally {
    socket.close();
  }
});

test('an admin reply notifies the customer and emails only while their tab is closed', async () => {
  clearChatWindows();
  const admin = await makeUser('chatadmin3@freddo.test', ROLES.ADMIN);
  const customer = await makeUser('chatter3@freddo.test');
  await api('/api/chat/mine/messages', { method: 'POST', token: customer.token, body: { text: 'أهلاً' } });
  const mine = await api('/api/chat/mine', { token: customer.token });
  const conversationId = mine.body.data.conversation.id;
  const before = mailsTo('chatter3@freddo.test').length;

  const reply = await api(`/api/chat/admin/${conversationId}/messages`, { method: 'POST', token: admin.token, body: { text: 'أهلاً بيك، تحت أمرك' } });
  assert.equal(reply.status, 201);
  await wait(120);

  const customerNotes = await Notification.find({ recipient: customer.user._id }).lean();
  assert.equal(customerNotes.length, 1);
  assert.equal(customerNotes[0].type, 'chat_reply');
  assert.equal(customerNotes[0].link, '/?chat=open');
  assert.equal(mailsTo('chatter3@freddo.test').length, before + 1, 'no open tab: the reply goes out by email');

  // With a tab open, the live chat is the notification - no second email.
  const socket = await openSocket(customer.token);
  try {
    await wait(120);
    clearChatWindows();
    await api(`/api/chat/admin/${conversationId}/messages`, { method: 'POST', token: admin.token, body: { text: 'وصلت؟' } });
    await wait(150);
    assert.equal(mailsTo('chatter3@freddo.test').length, before + 1, 'an open tab must not also get an email');
    assert.equal(await Notification.countDocuments({ recipient: customer.user._id }), 2);
  } finally {
    socket.close();
  }
});
