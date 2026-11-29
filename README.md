# Freddo Cafe Platform

MERN monorepo (MongoDB, Express, React, Node). Sprint 44: mail that never blocks. Email now goes through the **Brevo HTTPS API** when `BREVO_API_KEY` is set (`POST https://api.brevo.com/v3/smtp/email`, 8s timeout, no new dependency), because Railway and most free hosts block outbound SMTP and a sign-up there hung for 100 seconds waiting on it; SMTP stays as the fallback when no key is set. Every email (verification, order, status, chat, admin) is fire-and-forget with error logging, so no request ever waits on the mail provider. `REQUIRE_EMAIL_VERIFICATION=false` is a demo switch that marks new accounts verified at sign-up (default `true`; the boot log shows which mode is live). Sprint 44 also adds `npm run import-content -w server` (insert-only import of the marquee, banners and coupons, next to `import-menu`). Sprint 42: notifications. A bell for admins and customers with a server-backed unread count (live over the existing Socket.IO, re-read on load and after every reconnect, so a missed event is never a missed order), admin Web Push to the phone with deep links into the right admin tab (`web-push`, VAPID keys from env, dead subscriptions removed on 410), and notification emails in both directions on the existing SMTP layer (`ADMIN_NOTIFY_EMAIL` for the admin side). Sound is opt-in in the browser and the phone uses the system notification sound. Manifest + service worker added for installability (iPhone needs the home-screen install before push works). One new dependency, justified: web-push (RFC 8291/8292 encryption is not something to hand-roll). Sprint 40: fixed the admin recipe modal that never showed (an animation fill-mode left a transform on <main>, so fixed overlays were placed thousands of px down; regression test added), `npm run create-admin -w server` (safe, one admin only), trust proxy in production, SPA rewrites for static hosts, and the Arabic setup guide `docs/SETUP-AR.md` (OAuth, SMTP, Atlas, hosting, env vars). Sprint 39: safe menu import (`import-menu`, dry run by default, `--apply` adds only missing categories/items, never disables, deletes or overwrites, no users or orders) and the demo seed now refuses production or databases with real users/orders unless `--force`. Sprint 38: end-to-end pass over customer, admin and barista sides (API and real browser); fixed null order lines (500), oversized or malformed JSON bodies (500, now 413/400) and unknown order status names; menu search box and desserts/extras note; price separator no longer reads as an extra zero in Arabic. Sprint 37: the real printed Freddo menu (66 items, 9 categories, EGP prices, Arabic and English names) loaded by `server/src/seed/realMenu.js`; old demo items are switched off, not deleted; photos from Wikimedia Commons with credits in `client/public/menu/CREDITS.md`. To add it to an existing database run `npm run import-menu -w server` (dry run), then `npm run import-menu -w server -- --apply` (Sprint 39; the demo seed is for throwaway dev databases only). Sprint 36: admin-configurable loyalty rules (earn percent of order total, default 10; redeem threshold, default 100) via a singleton LoyaltySettings, cancel refunds what was actually spent. Sprint 35: admin menu CRUD (create/edit/delete items with variants, add-ons, image, flags) and category management (Category collection, rename syncs items, reorder drives public menu order, delete blocked while in use). Sprint 34: profile editing (name, phone) and avatar upload (multer + Cloudinary, old asset cleaned), avatar shown in header, chat (senderAvatar snapshot) and admin accounts. Sprint 33: email verification gates ordering (hashed single-use 24h token) and order-confirmation emails via nodemailer SMTP, env-gated with a console/outbox dev fallback (SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM, CLIENT_URL). Sprint 32: fulfillment
choice at checkout - pickup (default) or delivery with a required,
server-validated address; admin sees type + address on the order card,
customer sees it on the confirmation and order list; cash stays the only
payment. Sprints 29-31: chat identity
(senderName snapshots, initials avatars both sides) plus the sender-echo fix
(client listened for 'chat:new' while the server emits 'chat:message' - no
live event ever landed); checkout fixes (first size pre-selected, stale cart
lines repaired against the live menu, phone prefill - coupon was never
required); one-row mobile header with a color-coded nav drawer (portaled -
backdrop-blur traps fixed overlays); Google/Facebook login buttons always
visible, disabled-with-note until env keys land. Sprint 30 also closed the
loyalty-adjust gap (endpoint had no UI) and ran a full admin-control audit
(see the walkthrough). Sprint 28: admin-controlled
announcement marquee below the hero - bilingual phrases with reorder and
show/hide, singleton Marquee model, pure-CSS seamless loop (4-copy track,
RTL-correct direction), reduced-motion static fallback. Sprint 27: loyalty
close-out - 100 points = one free drink at checkout, drink-only enforced
server-side via a new admin-controlled isDrink catalog flag, atomic
point spend with ledger, cancel refunds exactly once, admin accounts
list shows customer balances; fixed a client bug that dropped couponCode
from order creation. Sprint 26: live
customer-admin chat - Socket.IO rooms with JWT handshake auth (the one
sanctioned new dependency, documented in the S26 walkthrough), REST
fallbacks, unread counters both ways, image messages (gated on Cloudinary),
admin conversation list. Sprint 25: barista search, admin recipe editor
end to end, 4 secondary banners, bigger product cards. Sprint 19: menu
images end to end (seeded SVGs, admin image swap). Sprint 18: visual
identity - always-on homepage hero, glowing Freddo mark + steam animation
on hero/login/register, register confirm-password. Sprint 17: OAuth sign-in
(Google + Facebook) - full authorization-code flow, verified-email account
linking, env-gated provider buttons, signed-state CSRF. Sprint 16:
Cloudinary
image uploads for banners - admin file upload, old-asset cleanup on
replace/delete, env-gated with the plain-URL path intact. Sprint 15: admin
content
CMS - homepage copy (tagline, menu headings) is DB-backed overrides with
i18n fallback, edited from a new admin tab. Sprint 14: admin
analytics dashboard - revenue/AOV/status counts, top sellers, coupons and
loyalty rollups, all aggregated server-side from real collections.
Sprint 13: homepage
banners - three admin-managed placements (main slider + two secondary),
campaign windows, CTA validation. Sprint 12: loyalty points -
earn on completed orders only, append-only ledger with per-order
idempotency, admin adjustments, balance on the account page. Sprint 11:
contact messages - public rate-limited form, admin inbox tab. Sprint 10:
reservations - table assignment, seatings, lead time, customer cancel.
Sprint 9: coupons - percent/fixed with expiry and usage caps, checkout field.
Sprint 8: reviews - verified-purchase badge, admin moderation. Sprint 7:
account management. Sprint 6: barista workspace + recipes. Sprint 5:
minimal admin. Sprint 4: orders -
server-authoritative COD orders with snapshots, idempotency, cancellation,
checkout + order history UI. Sprint 3: guest cart. Sprint 2: auth (JWT
access+refresh rotation, unified login). Sprint 1.5: feature-based layering
and the unified API response shape. Sprint 1: MongoDB + first bilingual
menu API + the Tailwind/shadcn frontend in Arabic (RTL) and English.

## Layout

- `server/` - Express API (Node, ES modules)
- `client/` - React frontend (Vite, Tailwind CSS, shadcn-style components)
- `docs/` - walkthroughs and decisions (Egyptian Arabic: one per sprint,
  `docs/WALKTHROUGH*.md`, currently up to Sprint 31).
- `client/public/photos/` - the cafe's real photos (optimized JPEGs) used by
  the hero slider, banners, about and gallery sections; each slot is
  replaceable from the admin CMS.
  `docs/OVERNIGHT-SUMMARY.md` is the 27-Nov overnight build summary
  (Egyptian Arabic). `docs/CONVENTIONS.md` is the standing blueprint every sprint follows
  (layering, error handling, response shape, naming, and the reasoning
  behind each).

## Tech stack (what and why)

**Server**
- **Node.js + Express 4** - the API runtime and framework. The industry
  default for MERN; the whole team-market knows it, and its middleware model
  is what our layered structure (CONVENTIONS.md) builds on.
- **MongoDB + Mongoose 8** - the database and its ODM. Menu data is document-
  shaped (items with embedded variants/add-ons), so a document store fits
  better than tables with joins. Mongoose adds schema validation and
  indexes in code, right next to the model.
- **dotenv** - loads `.env` in development. Twelve-factor: config comes from
  the environment, secrets never live in code.
- **cors** - lets the Vite dev server (port 5173) call the API (port 5000)
  in development. In production one origin serves both.
- **mongodb-memory-server** (dev) - a real MongoDB started in memory for
  tests. Tests hit a real database (catches real validation/query bugs)
  with zero credentials and zero setup.
- **bcryptjs** - password hashing. Pure JavaScript, so installs identically
  on every machine (no native builds), and explicitly approved by the
  requirements doc. Cost factor 12.
- **jsonwebtoken** - access/refresh JWT signing and verification.
- **cookie-parser** - reads the HttpOnly refresh cookie.
- **helmet** - the standard Express security headers, one line (doc 22).
- **express-rate-limit** - brute-force protection on login/register and
  the public contact form.
- **cloudinary** - the official Cloudinary SDK. Media hosting is planned as
  Cloudinary (doc 16): the DB stores URLs and public IDs, never binaries.
  Entirely env-gated; absent credentials keep the plain-URL flow.
- **multer** - parses multipart image uploads in memory. The uploaded file
  never touches server disk; it streams straight to Cloudinary.

**Client**
- **React 18 + Vite** - the UI library and build tool. React is the R in
  MERN; Vite gives instant dev-server startup and fast hot reload.
- **Tailwind CSS 3** - utility-first CSS. The Freddo identity (neon amber on
  near-black) lives in `tailwind.config.js` as design tokens, so colors and
  fonts stay consistent and are never hand-typed per component.
- **shadcn-style components** (`client/src/components/ui/`) - accessible,
  unstyled-by-default primitives (Radix) that we own and style with our
  tokens, instead of a fixed-look component library.
- **Vitest + Testing Library** (dev) - client test runner and DOM testing.
  Vitest shares Vite's config (zero extra setup); Testing Library forces
  tests to behave like a user, not like the implementation.
- **react-router-dom** - client-side routing (menu, login, register,
  account, role workspaces). Added in Sprint 2 when the app grew past one
  page.
- **zustand** - client state (the auth session). ~1KB, no boilerplate, and
  the state library named by the requirements doc.

**Tooling**
- **npm workspaces** - one `npm install` for server + client, one repo.
- **node --test** - the server's built-in test runner. No extra dependency
  for something Node already does well.

## Setup

```bash
npm install
cp server/.env.example server/.env   # put your real MONGO_URI in server/.env
cp client/.env.example client/.env
```

`server/.env` holds your secrets (the MongoDB connection string, the two
JWT secrets, optional first-admin credentials `ADMIN_EMAIL`/`ADMIN_PASSWORD`).
It is gitignored and must never be committed or shared. See
`docs/WALKTHROUGH-SPRINT2.md` for the full local auth setup.

## Run

```bash
npm run dev          # server + client together
npm run dev:server   # API only, http://localhost:5000
npm run dev:client   # frontend only, http://localhost:5173
```

## Seed the menu

```bash
npm run seed         # dev only: sample menu + demo customer + fake orders
```

**On a real database, never run `seed`.** Use the two insert-only importers
instead - they add what is missing and never overwrite an admin edit:

```bash
npm run import-menu -w server -- --apply   # the real printed menu (66 items)
npm run import-content -w server           # tables, marquee, social links,
                                           # sample banners, WELCOME10 coupon
npm run import-content -w server -- --dry-run   # only report what is missing
```

## API

- `GET /api/health` - liveness check
- `GET /api/menu` - available menu items (`?category=<slug>` to filter)
- `GET /api/menu/:slug` - one available item
- `POST /api/auth/register` - customer registration (role is always `customer`)
- `POST /api/auth/login` - unified login for all roles
- `POST /api/auth/refresh` - rotate the refresh cookie, get a new access token
- `POST /api/auth/logout` - revoke the refresh session
- `GET /api/auth/oauth/providers` - which OAuth buttons to show
- `GET /api/auth/oauth/google|facebook` - start the provider redirect
- `GET /api/auth/oauth/:provider/callback` - exchange, link-or-create,
  set the refresh cookie, land on `/oauth/callback`
- `GET /api/auth/me` - current user (Bearer access token)
- `POST /api/orders` - place a COD order (auth; ids+quantities only, the
  server re-prices; `Idempotency-Key` header makes retries safe)
- `GET /api/orders/mine` - the customer's orders
- `GET /api/orders/:id` - one order (owner or admin)
- `POST /api/orders/:id/cancel` - cancel while still pending
- `POST /api/reviews` / `GET /api/reviews` - write (auth) / read (public,
  visible-only) reviews
- `POST /api/coupons/validate` - check a coupon code against a cart total
- `POST /api/reservations` / `GET /api/reservations/mine` /
  `POST /api/reservations/:id/cancel` - book a table (auth)
- `POST /api/contact` - public, rate-limited contact form
- `GET /api/loyalty/mine` - the customer's points balance + recent ledger
- `GET /api/admin/analytics?from&to` - the operational dashboard (admin)
- `PATCH /api/admin/menu/:id/image` - swap a menu item's image (admin);
  accepts an https URL or a site-relative path, deletes the old Cloudinary
  asset best-effort
- `POST /api/admin/uploads` - image upload to Cloudinary (admin; 503
  `CLOUDINARY_NOT_CONFIGURED` until the env vars are set);
  `GET /api/admin/uploads/status` reports whether uploads are live
- `GET /api/content` - homepage copy overrides + section visibility
  (public); `GET /api/admin/content` + `PUT /api/admin/content/:key` (admin).
  Three key kinds: bilingual copy, URL/photo keys (https or site-relative),
  and section show/hide toggles
- `GET /api/banners?placement=main|secondary_left|secondary_right|offers` -
  active in-window banners (public); CRUD under `GET/POST /api/admin/banners`
  and `PATCH/DELETE /api/admin/banners/:id` (admin)
- `POST /api/loyalty/admin/adjust` - admin points correction (reason
  mandatory)
- `GET /api/admin/...` - staff dashboards (orders, menu, accounts, reviews,
  coupons, reservations, contact) - all admin-role only
- `GET /api/barista/...` - the barista workspace (today's queue, recipes)

Every response follows one shape (see `docs/CONVENTIONS.md`): success is
`{ success: true, data: ... }`, error is
`{ success: false, error: { code, message: { ar, en } } }`.

## Test

```bash
npm test             # server tests (in-memory MongoDB) + client tests
```
