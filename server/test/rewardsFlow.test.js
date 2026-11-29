import './env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import User from '../src/features/auth/user.model.js';
import MenuItem from '../src/features/menu/menuItem.model.js';
import Coupon from '../src/features/coupons/coupon.model.js';

// Sprint 44 regression: the two things that looked broken in the live demo.
//  1. A coupon must take its money off the order total the customer pays.
//  2. Points are earned when an order reaches `completed`, never at
//     placement - so a balance of 0 on a pending order is correct, and the
//     award must actually land once the order is completed.
// These run through the HTTP API, the same path the browser uses, so a break
// in the controller, the order service or the loyalty hook fails here.
let mongod;
let server;
let baseUrl;

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function tokenFor(email, role = 'customer') {
  await User.create({
    name: email,
    email: email,
    passwordHash: await User.hashPassword('secret123'),
    role,
    emailVerifiedAt: new Date(),
  });
  const login = await api('/api/auth/login', { method: 'POST', body: { email, password: 'secret123' } });
  return login.body.data.accessToken;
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
    slug: 'rewards-latte',
    name: { ar: 'لاتيه', en: 'Latte' },
    description: { ar: 'و', en: 'd' },
    category: { slug: 'hot-coffee', name: { ar: 'قهوة', en: 'Coffee' } },
    basePrice: 60,
    variants: [],
    addOns: [],
    isAvailable: true,
    isDrink: true,
  });
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongod.stop();
});

test('a percentage coupon comes off the order total the customer pays', async () => {
  await Coupon.create({ code: 'TAKE10', discountType: 'percentage', value: 10, minOrderAmount: 0 });
  const token = await tokenFor('coupon-pct@freddo.test');

  const check = await api('/api/coupons/validate', { method: 'POST', token, body: { code: 'take10', subtotal: 120 } });
  assert.equal(check.status, 200);
  assert.equal(check.body.data.discount, 12, 'lowercase code, 10% of 120');

  const res = await api('/api/orders', {
    method: 'POST',
    token,
    body: { phone: '01012345678', lines: [{ slug: 'rewards-latte', qty: 2 }], couponCode: 'TAKE10' },
  });
  assert.equal(res.status, 201);
  const order = res.body.data.order;
  assert.equal(order.subtotal, 120);
  assert.equal(order.discount, 12);
  assert.equal(order.total, 108);
  assert.equal(order.couponCode, 'TAKE10');
});

test('a fixed coupon takes its amount off, never more than the subtotal', async () => {
  await Coupon.create({ code: 'MINUS25', discountType: 'fixed', value: 25, minOrderAmount: 0 });
  await Coupon.create({ code: 'BIGOFF', discountType: 'fixed', value: 500, minOrderAmount: 0 });
  const token = await tokenFor('coupon-fixed@freddo.test');

  const order = await api('/api/orders', {
    method: 'POST',
    token,
    body: { phone: '01012345678', lines: [{ slug: 'rewards-latte', qty: 1 }], couponCode: 'MINUS25' },
  });
  assert.equal(order.body.data.order.discount, 25);
  assert.equal(order.body.data.order.total, 35);

  const capped = await api('/api/coupons/validate', { method: 'POST', token, body: { code: 'BIGOFF', subtotal: 60 } });
  assert.equal(capped.body.data.discount, 60, 'a fixed discount stops at the subtotal');
});

test('a minimum-order coupon is refused below its minimum, with a clear reason', async () => {
  await Coupon.create({ code: 'OVER100', discountType: 'percentage', value: 10, minOrderAmount: 100 });
  const token = await tokenFor('coupon-min@freddo.test');

  const small = await api('/api/coupons/validate', { method: 'POST', token, body: { code: 'OVER100', subtotal: 60 } });
  assert.equal(small.status, 400);
  assert.equal(small.body.error.code, 'COUPON_MIN_ORDER');

  const big = await api('/api/coupons/validate', { method: 'POST', token, body: { code: 'OVER100', subtotal: 120 } });
  assert.equal(big.status, 200);
  assert.equal(big.body.data.discount, 12);
});

test('points are earned on completion, not at placement', async () => {
  await Coupon.create({ code: 'POINTS10', discountType: 'percentage', value: 10, minOrderAmount: 0 });
  const token = await tokenFor('points@freddo.test');
  const adminToken = await tokenFor('points-admin@freddo.test', 'admin');

  const placed = await api('/api/orders', {
    method: 'POST',
    token,
    body: { phone: '01012345678', lines: [{ slug: 'rewards-latte', qty: 2 }], couponCode: 'POINTS10' },
  });
  assert.equal(placed.status, 201);
  const orderId = placed.body.data.order._id;
  assert.equal(placed.body.data.order.total, 108);

  // A pending order earns nothing: the balance stays at zero on purpose.
  const before = await api('/api/loyalty/mine', { token });
  assert.equal(before.body.data.balance, 0);
  assert.equal(before.body.data.transactions.length, 0);

  for (const to of ['confirmed', 'preparing', 'ready']) {
    const moved = await api(`/api/admin/orders/${orderId}/status`, { method: 'POST', token: adminToken, body: { to } });
    assert.equal(moved.status, 200);
  }
  const stillZero = await api('/api/loyalty/mine', { token });
  assert.equal(stillZero.body.data.balance, 0, 'nothing is awarded before completion');

  const done = await api(`/api/admin/orders/${orderId}/status`, { method: 'POST', token: adminToken, body: { to: 'completed' } });
  assert.equal(done.status, 200);

  const after = await api('/api/loyalty/mine', { token });
  assert.equal(after.body.data.balance, 10, '10% of the 108 paid');
  assert.equal(after.body.data.lifetimeEarned, 10);
  assert.equal(after.body.data.transactions[0].type, 'earn');
  assert.equal(after.body.data.transactions[0].points, 10);

  // Completing again must not double-award: the ledger is idempotent.
  await api(`/api/admin/orders/${orderId}/status`, { method: 'POST', token: adminToken, body: { to: 'completed' } });
  const again = await api('/api/loyalty/mine', { token });
  assert.equal(again.body.data.balance, 10);
});
