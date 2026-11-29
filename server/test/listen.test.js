import './env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listenHost, listenPort } from '../src/config/listen.js';

// Sprint 44: the two numbers every deploy depends on. A hosting platform
// reaches the container over IPv4, so production binds 0.0.0.0 explicitly
// instead of trusting Node's dual-stack default.
test('production binds 0.0.0.0, and an explicit HOST still wins', () => {
  assert.equal(listenHost({ NODE_ENV: 'production' }), '0.0.0.0');
  assert.equal(listenHost({ NODE_ENV: 'production', HOST: '127.0.0.1' }), '127.0.0.1');
});

test('development leaves the host to Node, so localhost keeps working', () => {
  assert.equal(listenHost({ NODE_ENV: 'test' }), undefined);
  assert.equal(listenHost({}), undefined);
});

test('the platform PORT is used, and a missing or nonsense one falls back to 5000', () => {
  assert.equal(listenPort({ PORT: '8080' }), 8080);
  assert.equal(listenPort({}), 5000);
  assert.equal(listenPort({ PORT: 'abc' }), 5000);
  assert.equal(listenPort({ PORT: '0' }), 5000);
  assert.equal(listenPort({ PORT: '70000' }), 5000);
});
