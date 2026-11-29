import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Table from '../features/reservations/table.model.js';
import Banner from '../features/banners/banner.model.js';
import SiteContent from '../features/content/siteContent.model.js';
import Marquee from '../features/marquee/marquee.model.js';
import Coupon from '../features/coupons/coupon.model.js';

// Sprint 44: the demo content a fresh database needs (tables, marquee, social
// links, sample banners, the WELCOME10 coupon) WITHOUT the parts of seed.js
// that are unsafe on a live site:
//   - no demo customer with a known password,
//   - no six weeks of fake orders,
//   - no switching off menu items that are not in the printed menu,
//   - no admin password rewrite.
//
// Every write here is INSERT-ONLY: $setOnInsert keyed by a natural id (table
// number, banner English title, content key, coupon code, the marquee
// singleton). Re-running it on a database the admin has already edited
// therefore changes nothing and creates no duplicates.

export const tables = [
  { number: 'T1', capacity: 2, zone: 'indoor' },
  { number: 'T2', capacity: 2, zone: 'indoor' },
  { number: 'T3', capacity: 4, zone: 'indoor' },
  { number: 'T4', capacity: 4, zone: 'outdoor' },
  { number: 'T5', capacity: 6, zone: 'indoor' },
  { number: 'T6', capacity: 8, zone: 'outdoor' },
];

export const defaultMarquee = {
  isEnabled: true,
  phrases: [
    { ar: 'قهوتك.. على مزاجك', en: 'Your coffee.. your mood' },
    { ar: 'اطلب أونلاين واستلم من الكاونتر', en: 'Order online, pick up at the counter' },
    { ar: 'كود WELCOME10 على أول طلب', en: 'Code WELCOME10 on your first order' },
    { ar: 'اجمع نقاطك.. 100 نقطة = مشروب فري', en: 'Collect points.. 100 points = a free drink' },
  ],
};

export const defaultSocials = [
  { key: 'socialFacebook', url: 'https://www.facebook.com/freddo.cafe' },
  { key: 'socialInstagram', url: 'https://www.instagram.com/freddo.cafe' },
  { key: 'socialTiktok', url: 'https://www.tiktok.com/@freddo.cafe' },
];

export const sampleBanners = [
  { placement: 'main', title: { ar: 'قهوتك.. على مزاجك', en: 'Your Coffee.. Your Mood' }, description: { ar: 'فريدو - الواسطى، بني سويف', en: 'Freddo - El Wasta, Beni Suef' }, imageUrl: '/photos/hero-storefront.jpg', ctaText: { ar: 'اطلب دلوقتي', en: 'Order now' }, ctaLink: '/#menu', sortOrder: 0 },
  { placement: 'main', title: { ar: 'قهوة كويسة.. مزاج كويس', en: 'Good Coffee Good Mood' }, description: { ar: 'تسوية فريدو الخاصة، بن محمص طازة', en: 'The Freddo house roast, freshly roasted' }, imageUrl: '/photos/hero-counter.jpg', ctaText: { ar: 'اتفضل على المنيو', en: 'See the menu' }, ctaLink: '/#menu', sortOrder: 1 },
  { placement: 'main', title: { ar: 'مشروبك المفضل مستنيك', en: 'Your favorite drink is waiting' }, description: { ar: 'جرب توقيعات فريدو', en: 'Try the Freddo signatures' }, imageUrl: '/photos/hero-drinks.jpg', ctaText: { ar: 'اطلب دلوقتي', en: 'Order now' }, ctaLink: '/#menu', sortOrder: 2 },
  { placement: 'secondary_left', title: { ar: 'احجز ترابيزتك', en: 'Book your table' }, description: { ar: 'مكانك جاهز على مدار اليوم', en: 'Your spot is ready all day' }, imageUrl: '/photos/photo-pink-room.jpg', ctaLink: '/reservations', sortOrder: 0 },
  { placement: 'secondary_left', title: { ar: 'حلويات فريدو', en: 'Freddo desserts' }, description: { ar: 'بسبوسة وتشيز كيك لوتس وغيرهم كتير', en: 'Basbousa, Lotus cheesecake and more' }, imageUrl: '/photos/photo-flower-ceiling.jpg', ctaText: { ar: 'اتفضل على المنيو', en: 'See the menu' }, ctaLink: '/#menu', sortOrder: 1 },
  { placement: 'secondary_right', title: { ar: 'نقاط الولاء', en: 'Loyalty points' }, description: { ar: 'اكسب نقطة مع كل طلب مكتمل', en: 'Earn a point with every completed order' }, imageUrl: '/photos/photo-grey-seating.jpg', ctaLink: '/account', sortOrder: 0 },
  { placement: 'secondary_right', title: { ar: 'اطلب من مكانك', en: 'Order from anywhere' }, description: { ar: 'اطلب أونلاين واستلم من الكاونتر', en: 'Order online and pick up at the counter' }, imageUrl: '/photos/hero-counter.jpg', ctaText: { ar: 'اطلب دلوقتي', en: 'Order now' }, ctaLink: '/#menu', sortOrder: 1 },
  { placement: 'offers', title: { ar: 'خصم الترحيب', en: 'Welcome deal' }, description: { ar: 'كود WELCOME10 على أول طلب', en: 'Code WELCOME10 on your first order' }, imageUrl: '/photos/hero-drinks.jpg', ctaText: { ar: 'اطلب بخصم', en: 'Order with the deal' }, ctaLink: '/#menu', sortOrder: 0 },
  { placement: 'offers', title: { ar: 'عرض الويكند', en: 'Weekend vibes' }, description: { ar: 'اجمع صحابك عندنا', en: 'Bring your crew over' }, imageUrl: '/photos/photo-pink-seating.jpg', ctaText: { ar: 'احجز مكانك', en: 'Book your spot' }, ctaLink: '/reservations', sortOrder: 1 },
];

export const welcomeCoupon = {
  code: 'WELCOME10',
  description: 'خصم ترحيبي ١٠٪ على أول طلب / 10% welcome discount',
  discountType: 'percentage',
  value: 10,
  // No minimum: a welcome coupon that refuses a single coffee is a coupon
  // the customer never gets to use (Sprint 44 demo finding).
  minOrderAmount: 0,
  maxDiscountAmount: 50,
  usageLimitPerUser: 1,
};

// One insert-only write, or - with dryRun - the same question asked without
// writing: "is this missing?". Returns 1 when the document would be created
// (or was), 0 when it is already there and is being left alone.
async function ensure(Model, filter, doc, dryRun) {
  if (dryRun) return (await Model.exists(filter)) ? 0 : 1;
  const res = await Model.updateOne(filter, { $setOnInsert: doc }, { upsert: true });
  return res.upsertedCount ? 1 : 0;
}

// Returns how many documents were actually created (or, with dryRun, how
// many are missing). Anything that already existed is counted as 0 and left
// exactly as it was.
export async function importContent({ dryRun = false } = {}) {
  const created = { tables: 0, marquee: 0, socials: 0, banners: 0, coupons: 0 };

  for (const table of tables) {
    created.tables += await ensure(Table, { number: table.number }, table, dryRun);
  }

  created.marquee += await ensure(Marquee, { singleton: 'main' }, defaultMarquee, dryRun);

  for (const social of defaultSocials) {
    const doc = { key: social.key, value: { ar: social.url, en: social.url } };
    created.socials += await ensure(SiteContent, { key: social.key }, doc, dryRun);
  }

  for (const banner of sampleBanners) {
    // Keyed by placement + slot, not by title: an admin who renames a banner
    // must not get a duplicate on the next run.
    created.banners += await ensure(Banner, { placement: banner.placement, sortOrder: banner.sortOrder }, banner, dryRun);
  }

  created.coupons += await ensure(Coupon, { code: welcomeCoupon.code }, welcomeCoupon, dryRun);

  return created;
}

if (process.argv[1] && process.argv[1].endsWith('importContent.js')) {
  (async () => {
    // --dry-run answers "what is missing?" without writing anything, so the
    // command is safe to run on a live database before deciding to import.
    const dryRun = process.argv.includes('--dry-run');
    await connectDB();
    const created = await importContent({ dryRun });
    const counts =
      `${created.tables} tables, ${created.marquee} marquee, ${created.socials} social links, ` +
      `${created.banners} banners, ${created.coupons} coupons`;
    if (dryRun) {
      console.log(`Dry run - would create: ${counts} / تجربة بس - ده اللي هيتضاف`);
      console.log('Nothing was written. Run the same command without --dry-run to import / مفيش حاجة اتكتبت، شغّله من غير --dry-run عشان تحمّل');
    } else {
      console.log(`Content imported: ${counts} / محتوى الموقع اتحمّل`);
      console.log('Insert-only: anything that already existed was left untouched / مفيش حاجة موجودة اتغيّرت');
    }
    await mongoose.disconnect();
  })().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
