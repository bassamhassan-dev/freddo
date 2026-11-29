import nodemailer from 'nodemailer';

// One tiny mail layer for the whole app (Sprint 33, Brevo API in Sprint 44).
// Three modes, picked by what the environment has:
//  1. BREVO_API_KEY set -> HTTPS API (https://api.brevo.com/v3/smtp/email).
//     This is the mode to use on a host that blocks outbound SMTP ports -
//     Railway blocks them, and an SMTP send there hangs until it times out,
//     which used to freeze a sign-up for 100 seconds.
//  2. SMTP_HOST set -> nodemailer (works anywhere SMTP is not blocked).
//  3. Nothing -> dev fallback: the email is logged and appended to `outbox`
//     so tests and local dev see exactly what would have been sent.
// Every send goes through sendMailSafe, which swallows transport errors and
// keeps the promise in `pending` so tests can flush it: a broken mail server
// must never fail a registration or an order.

export const outbox = [];

const transporter = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    })
  : null;

const fromAddress = () => process.env.MAIL_FROM || 'Freddo Cafe <no-reply@freddo.local>';

const brevoKey = () => process.env.BREVO_API_KEY || '';
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
// Short on purpose: the mail must never be the reason a request hangs.
const BREVO_TIMEOUT_MS = 8000;

// Which transport the boot log and the health of this feature hang on.
export function mailTransport() {
  if (brevoKey()) return 'brevo-api';
  if (transporter) return 'smtp';
  return 'none';
}

export function mailConfigured() {
  return mailTransport() !== 'none';
}

// "Freddo Cafe <no-reply@x>" -> { name, email }; a bare address still works.
export function parseSender(value) {
  const match = String(value).match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1] || 'Freddo Cafe', email: match[2].trim() };
  return { name: 'Freddo Cafe', email: String(value).trim() };
}

async function sendViaBrevo({ to, subject, text }) {
  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      'api-key': brevoKey(),
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({ sender: parseSender(fromAddress()), to: [{ email: to }], subject, textContent: text }),
    // No new dependency: fetch + AbortSignal does the timeout.
    signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`brevo api ${response.status} ${detail}`.trim().slice(0, 200));
  }
  return { delivered: true, via: 'brevo-api' };
}

async function sendMail({ to, subject, text }) {
  const message = { from: fromAddress(), to, subject, text };
  if (brevoKey()) return sendViaBrevo(message);
  if (!transporter) {
    outbox.push(message);
    console.log(`[mail:dev] to=${to} subject=${subject}`);
    return { delivered: false, logged: true };
  }
  await transporter.sendMail(message);
  return { delivered: true, via: 'smtp' };
}

// Sends in flight, so a test can wait for the background work it triggered.
const pending = new Set();

export async function sendMailSafe(message) {
  const task = (async () => {
    try {
      return await sendMail(message);
    } catch (err) {
      console.error(`[mail] send failed for ${message.to}: ${err.message}`);
      return { delivered: false, error: err.message };
    }
  })();
  pending.add(task);
  task.finally(() => pending.delete(task));
  return task;
}

// Tests only: wait until every background send has settled.
export async function flushMail() {
  while (pending.size) await Promise.allSettled([...pending]);
}

const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');

// Both emails are plain text, Arabic first with an English line under it.
export async function sendVerificationEmail(user, rawToken) {
  const link = `${clientUrl()}/verify-email?token=${rawToken}`;
  return sendMailSafe({
    to: user.email,
    subject: 'Freddo - أكد إيميلك / Confirm your email',
    text: [
      `أهلاً ${user.name}!`,
      '',
      'دوس على اللينك ده عشان تؤكد إيميلك وتقدر تطلب من فريدو:',
      link,
      '',
      'اللينك صالح لمدة 24 ساعة.',
      '',
      `Hi ${user.name}! Confirm your email to order from Freddo (link valid for 24 hours):`,
      link,
    ].join('\n'),
  });
}

export async function sendOrderConfirmationEmail(user, order) {
  const lines = order.items
    .map((item) => `- ${item.name.ar}${item.variantLabel ? ` (${item.variantLabel.ar})` : ''} × ${item.qty} = ${item.lineTotal} ج.م`)
    .join('\n');
  const fulfillment =
    order.fulfillmentType === 'delivery'
      ? `توصيل للبيت - العنوان: ${order.deliveryAddress}`
      : 'استلام من الفرع';
  return sendMailSafe({
    to: user.email,
    subject: `Freddo - طلبك ${order.orderNumber} وصلنا / Order received`,
    text: [
      `شكراً ${user.name}! طلبك اتسجل.`,
      '',
      `رقم الطلب: ${order.orderNumber}`,
      `طريقة الاستلام: ${fulfillment}`,
      '',
      lines,
      '',
      `الإجمالي: ${order.total} ج.م (الدفع كاش عند ${order.fulfillmentType === 'delivery' ? 'التوصيل' : 'الاستلام'})`,
      '',
      `Thanks ${user.name}! Your order ${order.orderNumber} is in. Total: ${order.total} EGP, cash on ${order.fulfillmentType === 'delivery' ? 'delivery' : 'pickup'}.`,
    ].join('\n'),
  });
}

// --- Sprint 42: the notification emails -----------------------------------
// Same rule as everything above: plain text, Arabic first with an English
// line under it, and every send goes through sendMailSafe so a dead mail
// server can never fail an order, a reservation or a contact message.
//
// The admin's address is configuration, never a guess:
// ADMIN_NOTIFY_EMAIL in server/.env (one address, or several separated by
// commas). Unset means "no admin email" - the in-app bell and Web Push
// still work, and the server logs that the email was skipped.
export function adminNotifyAddress() {
  return (process.env.ADMIN_NOTIFY_EMAIL || '').trim();
}

const orderLinesText = (order) =>
  order.items
    .map((item) => `- ${item.name.ar}${item.variantLabel ? ` (${item.variantLabel.ar})` : ''} × ${item.qty} = ${item.lineTotal} ج.م`)
    .join('\n');

const fulfillmentText = (order) =>
  order.fulfillmentType === 'delivery' ? `توصيل - ${order.deliveryAddress}` : 'استلام من الفرع';

export async function sendAdminNewOrderEmail(order) {
  const to = adminNotifyAddress();
  if (!to) return { delivered: false, skipped: 'no-admin-address' };
  return sendMailSafe({
    to,
    subject: `Freddo - طلب جديد ${order.orderNumber} / New order`,
    text: [
      'طلب جديد وصل ☕',
      '',
      `رقم الطلب: ${order.orderNumber}`,
      `الإجمالي: ${order.total} ج.م (كاش)`,
      `الاستلام: ${fulfillmentText(order)}`,
      `العميل: ${order.customer?.name || '-'} · ${order.customer?.phone || '-'}`,
      '',
      orderLinesText(order),
      '',
      `افتح لوحة الطلبات: ${clientUrl()}/admin?tab=orders`,
      '',
      `New order ${order.orderNumber} - ${order.total} EGP, cash.`,
    ].join('\n'),
  });
}

export async function sendAdminOrderCancelledEmail(order) {
  const to = adminNotifyAddress();
  if (!to) return { delivered: false, skipped: 'no-admin-address' };
  return sendMailSafe({
    to,
    subject: `Freddo - العميل لغى الطلب ${order.orderNumber} / Order cancelled`,
    text: [
      'العميل لغى طلبه.',
      '',
      `رقم الطلب: ${order.orderNumber}`,
      `الإجمالي: ${order.total} ج.م`,
      `العميل: ${order.customer?.name || '-'} · ${order.customer?.phone || '-'}`,
      '',
      `لوحة الطلبات: ${clientUrl()}/admin?tab=orders`,
      '',
      `The customer cancelled order ${order.orderNumber}.`,
    ].join('\n'),
  });
}

export async function sendAdminNewReservationEmail(reservation, customer) {
  const to = adminNotifyAddress();
  if (!to) return { delivered: false, skipped: 'no-admin-address' };
  return sendMailSafe({
    to,
    subject: `Freddo - حجز جديد ${reservation.reservationNumber} / New reservation`,
    text: [
      'حجز جديد مستني تأكيد 📅',
      '',
      `رقم الحجز: ${reservation.reservationNumber}`,
      `التاريخ: ${reservation.date} الساعة ${reservation.time}`,
      `عدد الأفراد: ${reservation.guestCount}`,
      `العميل: ${customer?.name || '-'} · ${customer?.email || '-'}${customer?.phone ? ` · ${customer.phone}` : ''}`,
      reservation.customerNotes ? `ملاحظات: ${reservation.customerNotes}` : '',
      '',
      `افتح الحجوزات: ${clientUrl()}/admin?tab=reservations`,
      '',
      `New reservation ${reservation.reservationNumber} for ${reservation.guestCount} on ${reservation.date} at ${reservation.time}.`,
    ]
      .filter((line) => line !== '')
      .join('\n'),
  });
}

export async function sendAdminReservationCancelledEmail(reservation, customer) {
  const to = adminNotifyAddress();
  if (!to) return { delivered: false, skipped: 'no-admin-address' };
  return sendMailSafe({
    to,
    subject: `Freddo - العميل لغى الحجز ${reservation.reservationNumber} / Reservation cancelled`,
    text: [
      'العميل لغى حجزه.',
      '',
      `رقم الحجز: ${reservation.reservationNumber}`,
      `التاريخ: ${reservation.date} الساعة ${reservation.time}`,
      `العميل: ${customer?.name || '-'} · ${customer?.email || '-'}`,
      '',
      `الحجوزات: ${clientUrl()}/admin?tab=reservations`,
      '',
      `The customer cancelled reservation ${reservation.reservationNumber}.`,
    ].join('\n'),
  });
}

export async function sendAdminContactEmail(message) {
  const to = adminNotifyAddress();
  if (!to) return { delivered: false, skipped: 'no-admin-address' };
  const body = String(message.message || '').slice(0, 800);
  return sendMailSafe({
    to,
    subject: `Freddo - رسالة جديدة: ${message.subject} / New message`,
    text: [
      `رسالة جديدة من ${message.name}`,
      '',
      `الموضوع: ${message.subject}`,
      `الإيميل: ${message.email}`,
      '',
      body,
      '',
      `الرسائل: ${clientUrl()}/admin?tab=messages`,
    ].join('\n'),
  });
}

export async function sendReservationReceivedEmail(user, reservation) {
  return sendMailSafe({
    to: user.email,
    subject: `Freddo - حجزك ${reservation.reservationNumber} وصلنا / Reservation received`,
    text: [
      `أهلاً ${user.name}!`,
      '',
      'استلمنا حجزك وهنأكده في أقرب وقت، وهنبعتلك إيميل تاني أول ما يتأكد.',
      '',
      `رقم الحجز: ${reservation.reservationNumber}`,
      `التاريخ: ${reservation.date} الساعة ${reservation.time}`,
      `عدد الأفراد: ${reservation.guestCount}`,
      '',
      `We received reservation ${reservation.reservationNumber} and will confirm it shortly.`,
    ].join('\n'),
  });
}

export async function sendReservationStatusEmail(user, reservation, label) {
  return sendMailSafe({
    to: user.email,
    subject: `Freddo - حجزك ${reservation.reservationNumber} / Reservation update`,
    text: [
      `أهلاً ${user.name}!`,
      '',
      label.ar,
      '',
      `رقم الحجز: ${reservation.reservationNumber}`,
      `التاريخ: ${reservation.date} الساعة ${reservation.time}`,
      '',
      label.en,
      '',
      `تفاصيل حجزك: ${clientUrl()}/reservations`,
    ].join('\n'),
  });
}

export async function sendOrderStatusEmail(user, order, label) {
  return sendMailSafe({
    to: user.email,
    subject: `Freddo - طلبك ${order.orderNumber} / Order update`,
    text: [
      `أهلاً ${user.name}!`,
      '',
      label.ar,
      '',
      `رقم الطلب: ${order.orderNumber}`,
      `الإجمالي: ${order.total} ج.م`,
      '',
      label.en,
      '',
      `تفاصيل طلبك: ${clientUrl()}/orders/${order._id}`,
    ].join('\n'),
  });
}

// Sprint 43: an admin answered the support chat. Sent only when no tab of the
// customer's is open (the chat widget already shows the reply live), and
// throttled by the chat window in notification.events - a conversation is not
// a reason to fill a mailbox.
export async function sendChatReplyEmail(user, preview) {
  return sendMailSafe({
    to: user.email,
    subject: 'Freddo - رد على رسالتك / Reply to your message',
    text: [
      `أهلاً ${user.name}!`,
      '',
      'فريق فريدو رد على رسالتك:',
      preview,
      '',
      'Freddo replied to your message:',
      preview,
      '',
      `افتح المحادثة: ${clientUrl()}/?chat=open`,
    ].join('\n'),
  });
}
