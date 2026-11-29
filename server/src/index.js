import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';
import { connectDB } from './config/db.js';
import { listenHost, listenPort } from './config/listen.js';
import { mailTransport } from './services/mail.service.js';
import { emailVerificationRequired } from './config/flags.js';
import { oauthDiagnostics } from './features/auth/oauth.providers.js';
import { attachChatSocket } from './features/chat/chat.socket.js';

const PORT = listenPort();
const HOST = listenHost();

async function start() {
  // Connect first, listen second: an API that serves a menu is useless
  // without its database, so we fail fast and loudly instead of answering
  // requests with errors.
  try {
    await connectDB();
  } catch (err) {
    console.error('Could not connect to MongoDB / مش قادرين نوصل بقاعدة البيانات');
    console.error(err.message);
    process.exit(1);
  }

  // One HTTP server hosts both the REST API and the chat Socket.IO.
  const server = createServer(app);
  attachChatSocket(server);
  // A port that cannot be opened must say so in words, not as a stack trace:
  // "EADDRINUSE" on a hosting platform almost always means a second instance.
  server.on('error', (err) => {
    console.error(`Could not start the server on ${HOST || 'the default host'}:${PORT} - ${err.message}`);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    console.log(`Freddo API listening on http://${HOST || 'localhost'}:${PORT} (PORT ${process.env.PORT ? 'came from the environment' : 'defaulted to 5000'})`);
    // Config report: names only, never values.
    for (const [name, d] of Object.entries(oauthDiagnostics())) {
      console.log(d.configured
        ? `[config] ${name} sign-in: ON (callback ${d.callbackPath})`
        : `[config] ${name} sign-in: OFF, missing ${d.missing.join(', ')}`);
      d.problems.forEach((x) => console.warn(`[config] ${name}: ${x}`));
    }
    const mail = mailTransport();
    console.log(
      `[config] email: ${
        mail === 'brevo-api'
          ? 'ON via Brevo API (HTTPS)'
          : mail === 'smtp'
            ? `ON via SMTP (${process.env.SMTP_HOST})`
            : 'OFF, set BREVO_API_KEY (recommended) or SMTP_HOST'
      }`
    );
    console.log(
      `[config] email verification: ${
        emailVerificationRequired() ? 'ON' : 'OFF (REQUIRE_EMAIL_VERIFICATION=false) - accounts are verified at sign-up'
      }`
    );
    // Sprint 43: push and the admin email are the two channels that fail
    // silently on purpose (a notification is a courtesy, never a reason for
    // an order to fail), so their config has to be visible at boot or not at
    // all. Names and counts only - never a key and never an address.
    const vapidMissing = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].filter((k) => !process.env[k]);
    console.log(`[config] push notifications: ${vapidMissing.length ? `OFF, missing ${vapidMissing.join(', ')} (npm run vapid-keys -w server)` : 'ON'}`);
    const adminEmails = (process.env.ADMIN_NOTIFY_EMAIL || '').split(',').map((x) => x.trim()).filter(Boolean);
    console.log(`[config] admin email: ${adminEmails.length ? `ON (${adminEmails.length} address${adminEmails.length > 1 ? 'es' : ''})` : 'OFF, ADMIN_NOTIFY_EMAIL missing'}`);
  });
}

start();
