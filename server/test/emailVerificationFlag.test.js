import './env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import User from '../src/features/auth/user.model.js';
import MenuItem from '../src/features/menu/menuItem.model.js';
import { outbox, flushMail } from '../src/services/mail.service.js';
import { emailVerificationRequired } from '../src/config/flags.js';

// Sprint 44: REQUIRE_EMAIL_VERIFICATION=false is the demo switch. With it
// off, a new customer is verified the moment they sign up (no email, no
// gate on ordering). With it missing or on, nothing changes at all.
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

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
  await MenuItem.create({
    slug: 'flag-latte',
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

beforeEach(() => {
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
});

after(async () => {
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
  server.close();
  await mongoose.disconnect();
  await mongod.stop();
});

test('the gate is on unless the variable says otherwise', () => {
  assert.equal(emailVerificationRequired(), true, 'missing variable keeps the gate');
  for (const on of ['true', 'TRUE', '1', 'yes', 'anything']) {
    process.env.REQUIRE_EMAIL_VERIFICATION = on;
    assert.equal(emailVerificationRequired(), true, `${on} keeps the gate`);
  }
  for (const off of ['false', 'FALSE', '0', 'off', 'no']) {
    process.env.REQUIRE_EMAIL_VERIFICATION = off;
    assert.equal(emailVerificationRequired(), false, `${off} turns the gate off`);
  }
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
});

test('with the gate off, sign-up marks the account verified and sends no email', async () => {
  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
  const email = 'demo-signup@freddo.test';
  const before = outbox.length;

  const res = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'ديمو', email, password: 'secret123' },
  });
  await flushMail();

  assert.equal(res.status, 201);
  assert.equal(res.body.data.user.emailVerified, true);
  assert.equal(outbox.length, before, 'no confirmation email is sent');
  const stored = await User.findOne({ email });
  assert.ok(stored.emailVerifiedAt, 'stored as verified');
  assert.equal(stored.verificationTokenHash, undefined);
});

test('with the gate off, a fresh customer can order without verifying', async () => {
  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
  const email = 'demo-order@freddo.test';
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'ديمو', email, password: 'secret123' },
  });
  assert.equal(reg.status, 201);

  const order = await api('/api/orders', {
    method: 'POST',
    token: reg.body.data.accessToken,
    body: { phone: '01012345678', lines: [{ slug: 'flag-latte', qty: 1 }] },
  });
  await flushMail();
  assert.equal(order.status, 201);
  assert.ok(order.body.data.order.orderNumber);
});

test('with the gate off, an older unverified account can order too', async () => {
  process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
  const email = 'legacy-unverified@freddo.test';
  await User.create({ name: 'قديم', email, passwordHash: await User.hashPassword('secret123') });
  const login = await api('/api/auth/login', { method: 'POST', body: { email, password: 'secret123' } });
  const order = await api('/api/orders', {
    method: 'POST',
    token: login.body.data.accessToken,
    body: { phone: '01012345678', lines: [{ slug: 'flag-latte', qty: 1 }] },
  });
  await flushMail();
  assert.equal(order.status, 201);
});
