import { Router } from 'express';
import { catchAsync } from '../../utils/catchAsync.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { ROLES } from '../../utils/roles.js';
import * as service from './notification.service.js';
import { pushConfigured, vapidPublicKey, saveSubscription, removeSubscription } from './push.service.js';

// Sprint 42 notification API. One rule shapes every route here: you only
// ever see your own notifications. There is no "all notifications"
// endpoint, no role-based list - the recipient field is the filter.
const router = Router();
router.use(requireAuth);

// GET /api/notifications - my latest + my unread count. This is the call
// the client repeats on load and after every socket reconnect, because a
// socket that was down missed events that the record still has.
router.get(
  '/',
  catchAsync(async (req, res) => {
    const { notifications, unread } = await service.listFor(req.user._id, { limit: req.query.limit });
    sendSuccess(res, 200, { notifications, unread });
  })
);

// GET /api/notifications/unread - the cheap count, for a tab that only
// needs to know whether the bell has a number on it.
router.get(
  '/unread',
  catchAsync(async (req, res) => {
    sendSuccess(res, 200, { unread: await service.unreadCount(req.user._id) });
  })
);

router.post(
  '/read-all',
  catchAsync(async (req, res) => {
    sendSuccess(res, 200, { marked: await service.markAllRead(req.user._id) });
  })
);

// --- Web Push (admins only) ----------------------------------------------
// Customer push is deliberately not built (documented): customers get
// email, and the admin is the one who has to hear about a new order while
// the site is closed.

router.get(
  '/push/key',
  requireRole(ROLES.ADMIN),
  catchAsync(async (req, res) => {
    sendSuccess(res, 200, { publicKey: pushConfigured() ? vapidPublicKey() : null });
  })
);

router.post(
  '/push/subscribe',
  requireRole(ROLES.ADMIN),
  catchAsync(async (req, res) => {
    if (!pushConfigured()) {
      throw new AppError(503, 'PUSH_NOT_CONFIGURED', 'إشعارات الموبايل مش متظبطة لسه', 'Push is not configured yet');
    }
    const saved = await saveSubscription(req.user, req.body?.subscription, req.get('user-agent'));
    if (!saved) {
      throw new AppError(400, 'INVALID_SUBSCRIPTION', 'بيانات الاشتراك مش مظبوطة', 'The push subscription is malformed');
    }
    sendSuccess(res, 201, { subscribed: true });
  })
);

router.post(
  '/push/unsubscribe',
  requireRole(ROLES.ADMIN),
  catchAsync(async (req, res) => {
    const removed = await removeSubscription(req.user, req.body?.endpoint);
    sendSuccess(res, 200, { removed });
  })
);

// Last: the generic id route, so 'unread' and 'read-all' are never eaten
// by it.
router.post(
  '/:id/read',
  catchAsync(async (req, res) => {
    sendSuccess(res, 200, { notification: await service.markRead(req.user._id, req.params.id) });
  })
);

export default router;
