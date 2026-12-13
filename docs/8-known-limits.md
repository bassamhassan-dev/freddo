# Known limits

What this build deliberately does not do yet, and what a deployment still has to solve.

## Payments and scope

Cash on delivery only; there is no card gateway. The app serves one shop, so there is no tenancy
layer and no multi-branch pricing.

## Email

Delivery is best effort. A failed send is logged and dropped, so a missing verification or order
email is not retried automatically.

## Optional services

Google and Facebook sign-in, Cloudinary uploads and web push are hidden or disabled until their keys
are set. Web push needs HTTPS, and on an iPhone the site has to be installed to the home screen
before notifications work.

## Data safety

The demo seed refuses production and refuses a database that already holds real users or orders. The
importers are the only supported way to load real menu and content data.

## Tests

The API suite starts a real MongoDB in memory, so it needs a machine that can run one.
