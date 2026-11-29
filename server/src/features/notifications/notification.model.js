import mongoose from 'mongoose';

// Sprint 42: one small record per thing a person needs to know about.
// Design decision (documented in WALKTHROUGH-SPRINT42): a real collection,
// not just a socket ping. A ping that nobody heard is gone forever - the
// record is what makes "I was offline for ten minutes" survivable, and it
// gives the bell a server-backed unread count that the client re-reads on
// load and on every reconnect.
//
// Arabic-first content: every notification carries both languages, exactly
// like the rest of the app, so the bell and the push message never show a
// language the reader did not pick.
export const NOTIFICATION_TYPES = [
  'order_new', // -> admins
  'order_cancelled', // -> admins (customer cancelled)
  'order_status', // -> the customer
  'reservation_new', // -> admins
  'reservation_cancelled', // -> admins
  'reservation_status', // -> the customer
  'contact_new', // -> admins
  'chat_new', // -> admins (a customer wrote in the support chat)
  'chat_reply', // -> the customer (an admin answered)
];

const bilingual = (required = true) => ({
  ar: { type: String, required, default: required ? undefined : '', trim: true },
  en: { type: String, required, default: required ? undefined : '', trim: true },
});

const notificationSchema = new mongoose.Schema(
  {
    // Who sees it. Every read is scoped by this field - that is the whole
    // security model of the feature: a customer can never read an admin's
    // notification, because it is simply not addressed to them.
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: bilingual(),
    body: bilingual(false),
    // Where the bell takes you: a client route, deep enough to land on the
    // right screen ('/admin?tab=orders', '/orders/<id>', ...).
    link: { type: String, default: '/account' },
    // The order / reservation / contact id this is about, so a client can
    // act on the thing itself without parsing the text.
    refId: { type: String },
    readAt: { type: Date },
  },
  { timestamps: true }
);

// The two queries the feature actually runs: "my latest" and "my unread".
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, readAt: 1 });

export function toPublic(doc) {
  return {
    id: doc._id,
    type: doc.type,
    title: doc.title,
    body: doc.body,
    link: doc.link,
    refId: doc.refId,
    read: Boolean(doc.readAt),
    createdAt: doc.createdAt,
  };
}

export default mongoose.model('Notification', notificationSchema);
