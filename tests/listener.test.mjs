import test from 'node:test';
import assert from 'node:assert/strict';
import { timingSafeEqual } from 'node:crypto';
import listener, { ToonationListener } from '../toonation-listener/src/index.js';

// Workers extends SubtleCrypto with timingSafeEqual; emulate that platform API in Node.
Object.defineProperty(crypto.subtle, 'timingSafeEqual', {
  configurable: true,
  value: (a, b) => timingSafeEqual(new Uint8Array(a), new Uint8Array(b)),
});

function environment() {
  const paths = [];
  const stub = { fetch: async req => {
    paths.push(new URL(typeof req === 'string' ? req : req.url).pathname);
    return Response.json({ status: { ok: true, connected: true, pending: 0 } });
  } };
  return { paths, env: { CONTROL_SECRET: 'local-test-only', TOONATION: {
    idFromName: value => value, get: () => stub,
  } } };
}

test('public health query parameters cannot restart or clear errors', async () => {
  const {env, paths} = environment();
  const response = await listener.fetch(new Request('https://local.test/health?restart=1&clear-error=1'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(paths, ['/overview']);
});

test('restart requires a valid control key', async () => {
  const {env, paths} = environment();
  const response = await listener.fetch(new Request('https://local.test/restart', {method:'POST'}), env);
  assert.equal(response.status, 401);
  assert.deepEqual(paths, []);
});

test('authenticated restart rejects GET and accepts POST', async () => {
  const {env, paths} = environment();
  const headers = {'x-control-key': env.CONTROL_SECRET};
  const rejected = await listener.fetch(new Request('https://local.test/restart', {headers}), env);
  assert.equal(rejected.status, 405);
  assert.deepEqual(paths, []);
  const response = await listener.fetch(new Request('https://local.test/restart', {method:'POST', headers}), env);
  assert.equal(response.status, 200);
  assert.deepEqual(paths, ['/stop', '/start']);
});

test('reading status preserves connection errors even if queue is empty', async () => {
  const values = new Map([['lastError', {message:'connection failed'}]]);
  const relay = new ToonationListener({storage:{get:async k=>values.get(k)}}, {});
  assert.equal((await relay.status()).lastError.message, 'connection failed');
  assert.equal(values.get('lastError').message, 'connection failed');
});
