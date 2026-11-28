import Notification, { toPublic } from './notification.model.js';
import User from '../auth/user.model.js';
import { emitToUser } from '../chat/chat.socket.js';
import { AppError } from '../../utils/AppError.js';

// The generic half of Sprint 42: create a record for one person or for the
// whole admin team, then tell whoever is connected right now. The domain
// half (which event creates which notification, plus email and push) lives
// in notification.events.js.

// Socket.IO does not replay anything: this emit only reaches tabs that are
// open this second. The record above is what makes the missed case work -
// the client re-reads its unread count on load and on every reconnect.
async function announce(doc) {
  const unread = await Notification.countDocuments({ recipient: doc.recipient, readAt: null });
  emitToUser(doc.recipient, 'notification:new', { notification: toPublic(doc), unread });
}

export async function notifyUser(userId, payload) {
  const doc = await Notification.create({ recipient: userId, ...payload });
  await announce(doc);
  return doc;
}

// Fan-out to every active admin. Admin accounts are few by design (one per
// branch owner), so a find + insertMany is the honest implementation - no
// roles collection, no fan-out queue.
export async function notifyAdmins(payload) {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
  if (admins.length === 0) return [];
  const docs = await Notification.insertMany(admins.map((a) => ({ recipient: a._id, ...payload })));
  for (const doc of docs) await announce(doc);
  return docs;
}

export async function listFor(userId, { limit = 20 } = {}) {
  const take = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const [rows, unread] = await Promise.all([
    Notification.find({ recipient: userId }).sort({ createdAt: -1 }).limit(take).lean(),
    Notification.countDocuments({ recipient: userId, readAt: null }),
  ]);
  return { notifications: rows.map(toPublic), unread };
}

export async function unreadCount(userId) {
  return Notification.countDocuments({ recipient: userId, readAt: null });
}

// Reading is scoped by recipient, so someone else's id answers exactly like
// a missing one: 404. The API never confirms that another person's
// notification exists.
export async function markRead(userId, id) {
  const doc = await Notification.findOneAndUpdate(
    { _id: id, recipient: userId },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!doc) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'الإشعار ده مش موجود', 'This notification does not exist');
  }
  return toPublic(doc);
}

export async function markAllRead(userId) {
  const result = await Notification.updateMany(
    { recipient: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return result.modifiedCount || 0;
}
