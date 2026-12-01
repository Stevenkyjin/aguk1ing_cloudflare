import test from 'node:test';
import assert from 'node:assert/strict';
import { ToonationListener } from '../toonation-listener/src/index.js';

const id = n => n.toString(16).padStart(32, '0');
const item = n => ({ id: id(n), firstAt: new Date().toISOString(), amount: 1000, name: 'fixture', message: '', attempts: 0 });
function fixture(initial = {}, key = 'local-receipt-fixture') {
  const data = new Map(Object.entries(structuredClone(initial)));
  const storage = {
    get: async k => structuredClone(data.get(k)),
    put: async (k, v) => typeof k === 'string' ? data.set(k, structuredClone(v)) :
      Object.entries(k).forEach(([name, value]) => data.set(name, structuredClone(value))),
    delete: async k => data.delete(k)
  };
  return { data, relay: new ToonationListener({ storage },
    { CHANNEL: 'test', STACK_API_URL: 'https://example.invalid/api/donation', DONATION_API_SECRET: key }) };
}

test('compares existing IDs before forwarding only provable missing donations', async t => {
  const old = {...item(5), firstAt: '2020-01-01T00:00:00Z'};
  const dead = [2,3,4].map(n => ({ ...item(n), lastError: '응답 (status 403)' }));
  const {relay, data} = fixture({pending: [item(1)], dead:[...dead, {...old,lastError:'status 401'}, item(6)]});
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ path: new URL(url).pathname, id:body.id });
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers['x-donation-key'], 'local-receipt-fixture');
    if (body.ids) return Response.json({ok:true,states:['processed','unseen','held','processed','unseen','unseen']});
    return Response.json({ok:true});
  });
  await relay.flushPending();
  assert.deepEqual(calls.map(c => [c.path,c.id]), [['/api/donation/receipts',undefined],['/api/donation',id(2)]]);
  assert.deepEqual(data.get('pending'), []);
  assert.deepEqual(data.get('dead').map(d => d.id), [id(3),id(5),id(6)]);
  const h = await relay.health();
  assert.equal(h.reconciliation.processed,2); assert.equal(h.reconciliation.held,1); assert.equal(h.reconciliation.review,2);
  assert.ok(!JSON.stringify(h).includes('fixture') && !JSON.stringify(h).includes(id(1)));
});
test('receipt failure and ambiguous success preserve the queue without ledger writes', async t => {
  const initial = [item(1)];
  const {relay, data} = fixture({pending:initial});
  const mock = t.mock.method(globalThis,'fetch', async () => Response.json({ok:false},{status:403}));
  await relay.flushPending();
  assert.deepEqual(data.get('pending'), initial); assert.equal(data.get('deliveryAuthBlocked'),true);
  mock.mock.mockImplementation(async url => new URL(url).pathname.endsWith('receipts')
    ? Response.json({ok:true,states:['unseen']}) : new Response('not a receipt'));
  await relay.flushPending();
  assert.equal(data.get('pending')[0].id, id(1)); assert.equal(data.get('dead').length,0);
  mock.mock.mockImplementation(async () => Response.json({ok:true,states:['processed']}));
  await relay.flushPending();
  assert.deepEqual(data.get('pending'), []); assert.equal((await relay.health()).deliveryAuthBlocked,false);
});
test('missing key and stopped state never send, forwarding auth errors retain original ID', async t => {
  const mock=t.mock.method(globalThis,'fetch', async () => {throw new Error('unexpected network');});
  const missing = fixture({pending:[item(1)]}, '');
  await missing.relay.flushPending(); assert.equal((await missing.relay.health()).deliveryAuthBlocked,true);
  const stopped = fixture({pending:[item(2)],stopped:true});
  await stopped.relay.flushPending(); assert.equal(mock.mock.callCount(),0);
  for (const status of [401,403]) {
    const {relay,data} = fixture({pending:[item(3)]});
    mock.mock.mockImplementation(async url => new URL(url).pathname.endsWith('receipts')
      ? Response.json({ok:true,states:['unseen']}) : Response.json({ok:false},{status}));
    await relay.flushPending();
    assert.equal(data.get('pending')[0].id,id(3)); assert.deepEqual(data.get('dead'),[]);
    assert.equal(data.get('deliveryAuthBlocked'),true);
  }
});
