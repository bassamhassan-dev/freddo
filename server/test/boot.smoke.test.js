import './env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Boot smoke test (Sprint 44). Unit tests import app.js and never run
// src/index.js, so a typo in the start-up code - an identifier used in the
// config log but never imported, for example - passed every test and then
// crashed production at boot. This test starts the real entry point as a
// separate process in NODE_ENV=production, waits for it to be listening, and
// reads the log lines it prints. If it exits instead of listening, the test
// fails with the child's own output.
const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let mongod;
let child;
let output = '';
let port;

function startServer(extraEnv = {}) {
  port = 5300 + Math.floor(Math.random() * 400);
  output = '';
  const proc = spawn(process.execPath, ['src/index.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      MONGO_URI: mongod.getUri('freddo'),
      PORT: String(port),
      CLIENT_URL: 'http://localhost:5173',
      JWT_ACCESS_SECRET: 'boot-smoke-access',
      JWT_REFRESH_SECRET: 'boot-smoke-refresh',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (chunk) => (output += chunk.toString()));
  proc.stderr.on('data', (chunk) => (output += chunk.toString()));
  return proc;
}

async function waitForLine(proc, needle, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (output.includes(needle)) return true;
    if (proc.exitCode !== null) {
      throw new Error(`server exited (code ${proc.exitCode}) before printing "${needle}". Output:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`timed out waiting for "${needle}". Output:\n${output}`);
}

before(async () => {
  mongod = await MongoMemoryServer.create();
});

after(async () => {
  if (child && child.exitCode === null) child.kill('SIGTERM');
  if (mongod) await mongod.stop();
});

test('the production entry point boots, listens, and reports its config', async () => {
  child = startServer({ BREVO_API_KEY: 'boot-smoke-key', REQUIRE_EMAIL_VERIFICATION: 'false' });
  await waitForLine(child, 'Freddo API listening');
  await waitForLine(child, '[config] email: ON via Brevo API (HTTPS)');
  await waitForLine(child, '[config] email verification: OFF (REQUIRE_EMAIL_VERIFICATION=false) - accounts are verified at sign-up');
  assert.equal(child.exitCode, null, `the server must still be running. Output:\n${output}`);

  const res = await fetch(`http://127.0.0.1:${port}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.status, 'ok');
  assert.equal(body.data.db, 'ok');

  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('exit', resolve));
});

test('with no mail provider and no demo flag the boot log says so, and the server still runs', async () => {
  child = startServer({ BREVO_API_KEY: '', SMTP_HOST: '', REQUIRE_EMAIL_VERIFICATION: '' });
  await waitForLine(child, 'Freddo API listening');
  await waitForLine(child, '[config] email: OFF, set BREVO_API_KEY (recommended) or SMTP_HOST');
  await waitForLine(child, '[config] email verification: ON');
  assert.equal(child.exitCode, null, `the server must still be running. Output:\n${output}`);

  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('exit', resolve));
  await mongoose.disconnect().catch(() => {});
});
