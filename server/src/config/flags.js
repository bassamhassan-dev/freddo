// Feature switches read from the environment at call time (not at import
// time) so a deploy or a test can flip them without rebuilding anything.
//
// REQUIRE_EMAIL_VERIFICATION=false turns the email-confirmation gate off:
// new customers are marked verified at sign-up, no confirmation email is
// sent, and ordering is open right away. It exists for demos and for a café
// whose mail provider is not set up yet. Anything other than an explicit
// false/0/off keeps the gate ON, so a missing or misspelled variable can
// never quietly weaken the live site.
export function emailVerificationRequired() {
  const raw = String(process.env.REQUIRE_EMAIL_VERIFICATION ?? '').trim().toLowerCase();
  return !['false', '0', 'off', 'no'].includes(raw);
}
