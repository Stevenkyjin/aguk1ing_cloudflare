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

test('public health reads a legacy object during rollout and only returns aggregate fields', async () => {
  const legacy = {
    status: { ok:true, connected:true, pending:1, lastError:'private text' },
    pending: [{firstAt:'2026-12-01T12:00:00Z', id:'private-id'}],
    dead: [{name:'private donor'}], raw:[{message:'private raw'}]
  };
  const stub = {fetch: async input => {
    const url = new URL(input);
    assert.equal(url.pathname, '/overview');
    assert.equal(url.searchParams.get('health'),'1');
    return Response.json(legacy);
  }};
  const response = await listener.fetch(new Request('https://local.test/health'), {
    TOONATION:{idFromName:n=>n,get:()=>stub}
  });
  const body = await response.json();
  assert.equal(response.status,200); assert.equal(body.pending,1); assert.equal(body.dead,1);
  assert.equal(body.oldestPendingAt,'2026-12-01T12:00:00.000Z');
  assert.equal(body.deliveryAuthBlocked,null); assert.equal(body.reconciliation,null);
  assert.ok(!JSON.stringify(body).includes('private'));
});

test('outer health reaches the current object without reading private raw history', async () => {
  const report={checkedAt:'2026-12-01T12:00:00Z',compared:2,processed:1,held:1,ready:0,review:0};
  const relay = new ToonationListener({storage:{get:async key => {
    assert.ok(!['raw','lastDonation','lastError'].includes(key));
    return {pending:[],dead:[{}],reconciliation:report}[key];
  }}}, {DONATION_API_SECRET:'fixture-only'});
  const env={TOONATION:{idFromName:n=>n,get:()=>({fetch:url=>relay.fetch(new Request(url))})}};
  const result=await listener.fetch(new Request('https://local.test/health'),env);
  const body=await result.json();
  assert.equal(result.status,503); assert.equal(body.connected,false);
  assert.equal(body.dead,1); assert.equal(body.deliveryAuthBlocked,false); assert.deepEqual(body.reconciliation,report);
});
