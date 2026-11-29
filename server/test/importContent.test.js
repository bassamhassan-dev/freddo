import './env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { importContent } from '../src/seed/importContent.js';
import Table from '../src/features/reservations/table.model.js';
import Banner from '../src/features/banners/banner.model.js';
import SiteContent from '../src/features/content/siteContent.model.js';
import Marquee from '../src/features/marquee/marquee.model.js';
import Coupon from '../src/features/coupons/coupon.model.js';
import User from '../src/features/auth/user.model.js';
import Order from '../src/features/orders/order.model.js';

// Sprint 44: the production-safe half of the seed. It fills the demo content a
// fresh database needs and nothing else - no demo customer, no fake orders -
// and it is insert-only, so running it on a live site never touches what the
// admin has already edited.
let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

beforeEach(async () => {
  await Promise.all([
    Table.deleteMany({}),
    Banner.deleteMany({}),
    SiteContent.deleteMany({}),
    Marquee.deleteMany({}),
    Coupon.deleteMany({}),
    User.deleteMany({}),
    Order.deleteMany({}),
  ]);
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

test('a fresh database gets tables, marquee, socials, banners and the welcome coupon - and no users or orders', async () => {
  const created = await importContent();

  assert.deepEqual(created, { tables: 6, marquee: 1, socials: 3, banners: 9, coupons: 1 });
  assert.equal(await Table.countDocuments(), 6);
  assert.equal(await Marquee.countDocuments(), 1);
  assert.equal(await SiteContent.countDocuments(), 3);
  assert.equal(await Banner.countDocuments(), 9);
  const coupon = await Coupon.findOne({ code: 'WELCOME10' }).lean();
  assert.equal(coupon.discountType, 'percentage');
  assert.equal(coupon.value, 10);

  // The unsafe parts of the old seed must not happen here.
  assert.equal(await User.countDocuments(), 0, 'no demo customer');
  assert.equal(await Order.countDocuments(), 0, 'no sample orders');
});

test('re-running it changes nothing and creates no duplicates', async () => {
  await importContent();
  const second = await importContent();
  assert.deepEqual(second, { tables: 0, marquee: 0, socials: 0, banners: 0, coupons: 0 });
  assert.equal(await Table.countDocuments(), 6);
  assert.equal(await Banner.countDocuments(), 9);
  assert.equal(await SiteContent.countDocuments(), 3);
  assert.equal(await Coupon.countDocuments(), 1);
});

test('admin edits survive a re-run, including a renamed banner', async () => {
  await importContent();

  await Banner.updateOne(
    { placement: 'main', sortOrder: 0 },
    { $set: { 'title.ar': 'عنوان الأدمن', 'title.en': 'Admin title' } }
  );
  await Marquee.updateOne({ singleton: 'main' }, { $set: { isEnabled: false, phrases: [{ ar: 'واحدة', en: 'one' }] } });
  await Coupon.updateOne({ code: 'WELCOME10' }, { $set: { value: 25 } });
  await Table.updateOne({ number: 'T6' }, { $set: { capacity: 12 } });

  const created = await importContent();
  assert.deepEqual(created, { tables: 0, marquee: 0, socials: 0, banners: 0, coupons: 0 });

  const banner = await Banner.findOne({ placement: 'main', sortOrder: 0 }).lean();
  assert.equal(banner.title.en, 'Admin title');
  assert.equal(await Banner.countDocuments(), 9, 'a renamed banner must not be duplicated');
  assert.equal((await Marquee.findOne({ singleton: 'main' }).lean()).isEnabled, false);
  assert.equal((await Coupon.findOne({ code: 'WELCOME10' }).lean()).value, 25);
  assert.equal((await Table.findOne({ number: 'T6' }).lean()).capacity, 12);
});

test('it only fills what is missing', async () => {
  await importContent();
  await Banner.deleteOne({ placement: 'offers', sortOrder: 1 });
  const created = await importContent();
  assert.equal(created.banners, 1);
  assert.equal(await Banner.countDocuments(), 9);
});

test('--dry-run reports what is missing and writes nothing', async () => {
  const planned = await importContent({ dryRun: true });
  assert.equal(planned.banners, 9, 'all four placements, hero included');
  assert.equal(planned.tables, 6);
  assert.equal(planned.marquee, 1);
  assert.equal(planned.socials, 3);
  assert.equal(planned.coupons, 1);

  assert.equal(await Banner.countDocuments({}), 0);
  assert.equal(await Table.countDocuments({}), 0);
  assert.equal(await Coupon.countDocuments({}), 0);

  // After a real import the same dry run reports nothing left to create.
  await importContent();
  const after = await importContent({ dryRun: true });
  assert.deepEqual(after, { tables: 0, marquee: 0, socials: 0, banners: 0, coupons: 0 });
});
