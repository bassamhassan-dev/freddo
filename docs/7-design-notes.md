# Design notes

The decisions in this codebase that cost something, and what each one cost. This is a reference,
not a tutorial.

## One folder per feature, four layers inside it

`features/menu/` holds its routes, controller, service and model. Changing the menu means opening one
folder, not four. **Cost:** file names repeat across features.

## No repository layer over Mongoose

Mongoose is already the data layer; a repository would be a function calling a function. **Cost:**
services call Mongoose directly, so replacing the database means touching every service.

## One response shape, and errors carry a code

Success is `{ success: true, data }` and failure is `{ success: false, error: { code, message } }`.
The client builds user-facing text from the code, so the API never decides which language the user
is reading. **Cost:** every error needs a code, and a new error without one is a hole.

## The server prices the order, and the order keeps a snapshot

The client sends item ids and quantities. The server re-reads prices, applies the coupon and writes
the priced lines, names and images onto the order, so a later price change never rewrites history.
**Cost:** duplicated data, and a checkout that cannot be done from the cart alone.

## The idempotency key is required

A retried order request returns the same order instead of a second one. **Cost:** every client sends
the header.

## Loyalty is an append-only ledger

Points are earned on completed orders, spent atomically at checkout, and refunded exactly once on
cancellation. The balance is a sum, never a stored number that can drift. **Cost:** more rows and a
balance computed per read.

## Email is fire-and-forget over the Brevo HTTPS API

Hosts like Railway block outbound SMTP, and a sign-up once hung for 100 seconds waiting on it, so
mail goes over HTTPS when a Brevo key is set and falls back to SMTP when it is not. No request waits
on the mail provider. **Cost:** a failed send is a log line, not a retry queue.

## Every external service is optional at boot

Cloudinary, the OAuth providers and web push are env-gated, and the path without them is a real path:
plain image URLs, hidden buttons, no push. **Cost:** two branches in several places.

## The demo seed is guarded, and the importers are insert-only

The seed refuses production and refuses a database with real users or orders; the importers add what
is missing and never overwrite an admin edit. **Cost:** the seed cannot repair bad demo data in
place.
