import { Router } from 'express';
import mongoose from 'mongoose';
import { sendSuccess } from '../../utils/apiResponse.js';

// Liveness check for monitoring and smoke tests. Synchronous, so it needs
// no catchAsync; even this small handler answers in the unified shape.
const router = Router();

// Sprint 44: the check now says whether the database is reachable, not just
// that Node is alive. It stays 200 either way on purpose: hosting health
// checks restart a service that answers 503, and restarting will not bring a
// database back - the point is to SEE it (a monitor watching this field), not
// to loop.
router.get('/', async (req, res) => {
  let db = 'down';
  if (mongoose.connection.readyState === 1) {
    try {
      await mongoose.connection.db.admin().ping();
      db = 'ok';
    } catch {
      db = 'down';
    }
  }
  sendSuccess(res, 200, { status: db === 'ok' ? 'ok' : 'degraded', db, uptime: process.uptime() });
});

export default router;
