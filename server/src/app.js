import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import healthRouter from './features/health/health.routes.js';
import authRouter from './features/auth/auth.routes.js';
import orderRouter from './features/orders/order.routes.js';
import adminRouter from './features/admin/admin.routes.js';
import baristaRouter from './features/barista/barista.routes.js';
import reviewRouter from './features/reviews/review.routes.js';
import couponRouter from './features/coupons/coupon.routes.js';
import reservationRouter from './features/reservations/reservation.routes.js';
import contactRouter from './features/contact/contact.routes.js';
import loyaltyRouter from './features/loyalty/loyalty.routes.js';
import chatRoutes from './features/chat/chat.routes.js';
import bannerRouter from './features/banners/banner.routes.js';
import contentRouter from './features/content/content.routes.js';
import marqueeRouter from './features/marquee/marquee.routes.js';
import uploadRouter from './features/uploads/upload.routes.js';
import menuRouter from './features/menu/menu.routes.js';
import notificationRouter from './features/notifications/notification.routes.js';
import { notFound } from './middleware/notFound.js';
import { globalErrorHandler } from './middleware/globalErrorHandler.js';

// The Express app is separate from index.js so tests can import it
// without opening a real port or connecting to a database.
//
// Wiring order is the architecture in miniature: routes first, then the
// 404 catcher for anything unmatched, then the one global error handler
// that writes every error response the API ever sends.
const app = express();

// Security headers by default (doc 22); credentials:true lets the Vite dev
// origin send the refresh cookie across ports in development.
// Behind a hosting proxy (Render, Railway, Nginx) the request arrives as http;
// trusting the first proxy makes req.protocol https, which the OAuth redirect
// URI and the Secure cookie both depend on.
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
// CSP off: this server now also answers with the built client's index.html
// (one free service, one origin - see below), and helmet's default policy
// blocks Google Fonts. The API itself returns JSON, where a CSP means nothing.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/orders', orderRouter);
app.use('/api/admin', adminRouter);
app.use('/api/barista', baristaRouter);
app.use('/api/reviews', reviewRouter);
app.use('/api/coupons', couponRouter);
app.use('/api/reservations', reservationRouter);
app.use('/api/contact', contactRouter);
app.use('/api/loyalty', loyaltyRouter);
app.use('/api/chat', chatRoutes);
app.use('/api/banners', bannerRouter);
app.use('/api/content', contentRouter);
app.use('/api/marquee', marqueeRouter);
app.use('/api/admin/uploads', uploadRouter);
app.use('/api/menu', menuRouter);
app.use('/api/notifications', notificationRouter);

// Sprint 44: one free service can host both halves of the project. When the
// client build exists and we are running in production, this server answers
// with the built SPA too, so the site and the API share ONE origin: no CORS,
// and the refresh cookie (SameSite=Lax) is first-party - which is exactly what
// a free *.onrender.com URL cannot give you across two services.
// In development the client runs on Vite and this block does nothing.
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
const clientIndex = join(clientDist, 'index.html');
const servingClient = () => process.env.NODE_ENV === 'production' && existsSync(clientIndex);

app.use(
  express.static(clientDist, {
    index: false,
    maxAge: '1h',
    // A cached service worker is a broken deploy waiting to happen.
    setHeaders: (res, path) => {
      if (path.endsWith('sw.js')) res.setHeader('cache-control', 'no-store');
    },
  })
);
// Everything that is not the API gets index.html, so /admin and /orders/<id>
// work on a refresh. /api/* keeps its own 404 JSON.
app.get(/^\/(?!api\/).*/, (req, res, next) => {
  if (!servingClient()) return next();
  res.sendFile(clientIndex);
});

app.get('/', (req, res) => {
  res.json({ name: 'Freddo API', status: 'running' });
});

app.use(notFound);
app.use(globalErrorHandler);

export default app;
