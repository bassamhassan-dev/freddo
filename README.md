# Freddo

A web app for a single coffee shop. Customers order ahead and pay cash on delivery or pick up in
store, and the staff run the menu, the order queue and the site from an admin panel. The interface
is Arabic and English with an RTL layout.

**Status:** paused. The build is complete through its last sprint, and it is not running in
production.
**Contact:** Bassam Hassan, bassamhassan.dev@gmail.com

## What it does

- **Menu and cart.** Categories and search, an item page with sizes and add-ons, a guest cart, and
  coupons applied at checkout.
- **Checkout and orders.** Pickup or delivery with a required, server-validated address, cash on
  delivery only, order history, and cancellation while an order is still pending.
- **Reservations and loyalty.** Table booking with seatings and lead time, loyalty points earned on
  completed orders and spent on a free drink, and reviews with a verified-purchase badge.
- **Shop workspace.** A barista queue with recipes, and an admin panel for the menu and categories,
  orders and their statuses, banners and the announcement marquee, homepage copy, coupons, loyalty
  rules, reservations, reviews, the contact inbox, customer accounts and analytics.
- **Chat and notifications.** Customer to shop chat over Socket.IO, a notification bell, web push to
  the owner's phone, and email for both directions.

## Stack

Node and Express 4, MongoDB with Mongoose, bcryptjs for password hashing, JWT with a rotating refresh
token in an httpOnly cookie, Socket.IO authenticated at the handshake, React 18 with Vite and
Tailwind, and zustand for the session. The API tests use Node's built-in test runner and
mongodb-memory-server; the client tests use Vitest and Testing Library.

## Run it

Requires Node 20 or later and MongoDB, local or Atlas.

```bash
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
npm run seed
npm run dev
```

The API listens on port 5000 and the client on 5173. `server/.env` needs `MONGO_URI`,
`JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`; the rest has working defaults. Google and Facebook
sign-in, Cloudinary uploads and web push stay off until their keys are set.

The first admin comes from the environment:

```bash
npm run create-admin -w server
```

```bash
npm test
```

The demo seed is for a throwaway database and refuses to run in production. On a database with real
data, use the insert-only importers instead: `npm run import-menu -w server -- --apply` for the
printed menu and `npm run import-content -w server` for the tables, banners and welcome coupon.

## Documentation

- [Design notes](docs/design-notes.md): the decisions that cost something, and what each one cost.
- [Known limits](docs/known-limits.md): what is deliberately not built.
- [Conventions](docs/CONVENTIONS.md): the layering, error and response rules the code follows.
