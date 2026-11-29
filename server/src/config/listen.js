// Sprint 44: where the process listens, in one place, so a deploy that cannot
// reach the app is a one-line answer instead of a guess.
//
// Host: a hosting platform (Railway, Render, Fly) reaches the container over
// its private IPv4 network. Node's default is the IPv6 wildcard with
// dual-stack, which is usually fine - but "usually" is not a good answer for
// the one thing every request depends on, so production binds 0.0.0.0
// explicitly. Development keeps Node's default so localhost behaves.
//
// Port: platforms inject PORT and route to it. If it is missing or nonsense we
// fall back to 5000, which is what the local .env and the docs use.
export function listenHost(env = process.env) {
  if (env.HOST) return env.HOST;
  return env.NODE_ENV === 'production' ? '0.0.0.0' : undefined;
}

export function listenPort(env = process.env) {
  const port = Number(env.PORT);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : 5000;
}
