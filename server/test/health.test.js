import './env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(() => server.close());

test('GET /api/health answers and reports the database state', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  // This file deliberately runs without a database, so the honest answer here
  // is "degraded / down"; a connected server says "ok".
  assert.ok(['ok', 'degraded'].includes(body.data.status));
  assert.ok(['ok', 'down'].includes(body.data.db));
  assert.equal(typeof body.data.uptime, 'number');
});

test('GET / returns the API name', async () => {
  const res = await fetch(`${baseUrl}/`);
  const body = await res.json();
  assert.equal(body.name, 'Freddo API');
});

// Sprint 44: one free service hosts both halves - the built client is served
// from this same origin in production, so the SPA's deep links work and the
// refresh cookie stays first-party.
test('in production the server serves the built client, and /api/* keeps its JSON 404', async () => {
  const { existsSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { join } = await import('node:path');
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  const index = join(dist, 'index.html');
  const created = !existsSync(index);
  if (created) {
    mkdirSync(dist, { recursive: true });
    writeFileSync(index, '<!doctype html><title>Freddo test</title><div id="root"></div>');
  }
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const page = await fetch(`${baseUrl}/admin`);
    assert.equal(page.status, 200);
    assert.ok((page.headers.get('content-type') || '').includes('text/html'));
    assert.ok((await page.text()).includes('id="root"'));

    const unknownApi = await fetch(`${baseUrl}/api/nope`);
    assert.equal(unknownApi.status, 404);
    assert.ok((unknownApi.headers.get('content-type') || '').includes('application/json'));
  } finally {
    process.env.NODE_ENV = previous;
    if (created) rmSync(dist, { recursive: true, force: true });
  }
});
